import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as acknowledge } from "@/app/api/v1/admin/orders/[id]/acknowledge/route";
import { PATCH as setPayment } from "@/app/api/v1/admin/orders/[id]/payment/route";
import { POST as ready } from "@/app/api/v1/admin/orders/[id]/ready/route";
import { GET as getOrder } from "@/app/api/v1/admin/orders/[id]/route";
import { PATCH as setStatus } from "@/app/api/v1/admin/orders/[id]/status/route";
import { GET as live } from "@/app/api/v1/admin/orders/live/route";
import { GET as list } from "@/app/api/v1/admin/orders/route";
import { POST as search } from "@/app/api/v1/admin/orders/search/route";
import { PATCH as setCategory } from "@/app/api/v1/admin/categories/[slug]/route";
import { PUT as setCategoryImage } from "@/app/api/v1/admin/categories/[slug]/image/route";
import { PUT as setCategoryOrder } from "@/app/api/v1/admin/categories/order/route";
import { POST as addCategory } from "@/app/api/v1/admin/categories/route";
import { GET as menu } from "@/app/api/v1/admin/menu/route";
import { PATCH as setOrdering } from "@/app/api/v1/admin/ordering/route";
import { GET as overview } from "@/app/api/v1/admin/overview/route";
import { PATCH as setAvailability } from "@/app/api/v1/admin/products/[id]/availability/route";
import { DELETE as removeImage, PUT as setImage } from "@/app/api/v1/admin/products/[id]/image/route";
import { PATCH as setProduct } from "@/app/api/v1/admin/products/[id]/route";
import { PUT as setProductOrder } from "@/app/api/v1/admin/products/order/route";
import { POST as addProduct } from "@/app/api/v1/admin/products/route";
import { GET as report } from "@/app/api/v1/admin/reports/route";
import { GET as settings, PATCH as setSettings } from "@/app/api/v1/admin/settings/route";
import { POST as setupPassword } from "@/app/api/v1/admin/setup-password/route";
import { PATCH as changeStaff } from "@/app/api/v1/admin/staff/[id]/route";
import { POST as setupLink } from "@/app/api/v1/admin/staff/[id]/setup-link/route";
import { GET as staffList, POST as invite } from "@/app/api/v1/admin/staff/route";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { GET as media } from "@/app/media/[file]/route";
import { today } from "@/lib/admin/dates";
import { adminPages, adminSections, sectionsFor } from "@/lib/admin/nav";
import { site } from "@/config/site";
import { db } from "@/server/db";
import { loadStorefront } from "@/server/menu";
import { roles as roleDefinitions, type RoleKey } from "@/server/permissions";
import { runRetention } from "@/server/retention";
import { deliveryOrder, openRestaurant, params, PASSWORD, post, read, request, resetDatabase, signIn } from "./helpers";

type Session = { cookie: string };
const roles = ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER", "KITCHEN_STAFF", "DELIVERY_MANAGER"] as const;
const staff = {} as Record<RoleKey, Session>;
const pickup = {
  ...deliveryOrder, mode: "pickup", zoneId: null, address: "", paymentMethod: "CASH_AT_PICKUP", expectedTotal: 59_700,
};

beforeAll(async () => {
  await resetDatabase();
  for (const role of roles) staff[role] = await signIn(role);
  await openRestaurant();
});
beforeEach(() => db().$executeRaw`DELETE FROM rate_limits`);

const as = (who: RoleKey, body?: unknown, method?: string, path = "/") =>
  request(path, { headers: staff[who], body, method });
const place = async (order: object = deliveryOrder) => {
  const { data } = await post(order);
  return (await db().order.findUniqueOrThrow({ where: { reference: data.reference } })).id;
};
const move = async (who: RoleKey, id: string, expectedStatus: string, status: string, note?: string) =>
  read(await setStatus(as(who, { status, expectedStatus, note }, "PATCH"), params({ id })));
const complete = async (id: string, mode: "pickup" | "delivery") => {
  await move("SUPER_ADMIN", id, "RECEIVED", "ACCEPTED");
  await move("SUPER_ADMIN", id, "ACCEPTED", "PREPARING");
  await move("SUPER_ADMIN", id, "PREPARING", "READY");
  const out = mode === "pickup" ? "READY" : "OUT_FOR_DELIVERY";
  if (mode === "delivery") await move("SUPER_ADMIN", id, "READY", out);
  expect((await move("SUPER_ADMIN", id, out, "COMPLETED")).status).toBe(200);
};
const change = async (who: RoleKey, body: unknown) => read(await setSettings(as(who, body, "PATCH"), {}));
const product = async (slug: string) => (await loadStorefront()).products.find((p) => p.id === slug);

describe("who may use what", () => {
  const id = "00000000-0000-7000-8000-000000000000";
  const uid = params({ id });
  const slug = params({ slug: "starters" });
  const fries = params({ id: "plain-fries" });
  const calls: [string, RoleKey[], (s?: Session) => Promise<Response>][] = [
    ["live feed", [...roles], (h) => live(request("/", { headers: h }), {})],
    ["search", [...roles], (h) => search(request("/", { headers: h, body: { limit: 1 } }), {})],
    ["acknowledge", ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER"], (h) => acknowledge(request("/", { headers: h, method: "POST" }), uid)],
    ["ready", ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER", "KITCHEN_STAFF"], (h) => ready(request("/", { headers: h, method: "POST" }), uid)],
    ["overview", ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER", "DELIVERY_MANAGER"], (h) => overview(request("/", { headers: h }), {})],
    ["reports", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => report(request("/?from=2026-01-01&to=2026-01-02", { headers: h }), {})],
    ["menu", ["SUPER_ADMIN", "RESTAURANT_MANAGER", "ORDER_MANAGER", "KITCHEN_STAFF"], (h) => menu(request("/", { headers: h }), {})],
    ["add product", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => addProduct(request("/", { headers: h, body: {} }), {})],
    ["order products", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setProductOrder(request("/", { headers: h, method: "PUT", body: {} }), {})],
    ["add category", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => addCategory(request("/", { headers: h, body: {} }), {})],
    ["edit product", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setProduct(request("/", { headers: h, method: "PATCH", body: {} }), fries)],
    ["photo", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setImage(request("/", { headers: h, method: "PUT" }), fries)],
    ["remove photo", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => removeImage(request("/", { headers: h, method: "DELETE" }), params({ id: "nothing" }))],
    ["category", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setCategory(request("/", { headers: h, method: "PATCH", body: {} }), slug)],
    ["category photo", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setCategoryImage(request("/", { headers: h, method: "PUT" }), slug)],
    ["category order", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setCategoryOrder(request("/", { headers: h, method: "PUT", body: { slugs: ["x"] } }), {})],
    ["settings", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => settings(request("/", { headers: h }), {})],
    ["save settings", ["SUPER_ADMIN", "RESTAURANT_MANAGER"], (h) => setSettings(request("/", { headers: h, method: "PATCH", body: {} }), {})],
    ["staff", ["SUPER_ADMIN"], (h) => staffList(request("/", { headers: h }), {})],
    ["invite", ["SUPER_ADMIN"], (h) => invite(request("/", { headers: h, body: {} }), {})],
    ["change staff", ["SUPER_ADMIN"], (h) => changeStaff(request("/", { headers: h, method: "PATCH", body: { active: true } }), uid)],
    ["setup link", ["SUPER_ADMIN"], (h) => setupLink(request("/", { headers: h, method: "POST" }), uid)],
  ];
  it.each(calls)("%s", async (_name, allowed, call) => {
    expect((await call()).status).toBe(401);
    for (const role of roles) {
      const { status } = await call(staff[role]);
      if (allowed.includes(role)) expect([401, 403]).not.toContain(status);
      else expect(status).toBe(403);
    }
  });

  it("gives each role only the parts of the dashboard it may see", async () => {
    const parts = async (who: RoleKey) => {
      const { data } = await read(await overview(as(who), {}));
      return ["sales", "customers", "website", "setup"].filter((k) => data[k] !== null);
    };
    expect(await parts("SUPER_ADMIN")).toEqual(["sales", "customers", "website", "setup"]);
    expect(await parts("RESTAURANT_MANAGER")).toEqual(["sales", "customers", "website", "setup"]);
    expect(await parts("ORDER_MANAGER")).toEqual(["customers"]);
    expect(await parts("DELIVERY_MANAGER")).toEqual(["customers"]);
  });
});

describe("live orders", () => {
  it("shows open orders and drops finished ones", async () => {
    const id = await place();
    const feed = async () => (await read(await live(as("ORDER_MANAGER"), {}))).data;
    const first = await feed();
    expect(first.ordering).toMatchObject({ live: true, openNow: true });
    expect(first.orders.find((o: { id: string }) => o.id === id)).toMatchObject({
      status: "RECEIVED", acknowledged: false, totals: { total: 69_700 }, customer: { phone: "+923001234567" },
    });
    await move("ORDER_MANAGER", id, "RECEIVED", "REJECTED", "Out of potatoes");
    expect((await feed()).orders.some((o: { id: string }) => o.id === id)).toBe(false);
  });

  it("gives the kitchen only orders to cook, without money, names or reasons", async () => {
    const waiting = await place();
    const cooking = await place({ ...deliveryOrder, instructions: "Call 0300 1234567 at the gate" });
    await move("ORDER_MANAGER", cooking, "RECEIVED", "ACCEPTED");
    const { data } = await read(await live(as("KITCHEN_STAFF"), {}));
    const ids = data.orders.map((o: { id: string }) => o.id);
    expect(ids).toContain(cooking);
    expect(ids).not.toContain(waiting);
    expect(data.orders.find((o: { id: string }) => o.id === cooking)).toMatchObject({
      totals: null, payment: null, customer: null, instructions: null, hiddenNote: true,
      items: [{ name: "Plain Fries", quantity: 3, unitPrice: null, lineTotal: null }],
    });
    expect(JSON.stringify(data)).not.toMatch(/69700|59700|1234567|Test Customer|Test Street/);
    // Asking for other statuses doesn't get round it.
    const other = await read(await list(as("KITCHEN_STAFF", undefined, "GET", "/?status=RECEIVED"), {}));
    expect(other.data.orders).toEqual([]);
  });

  it("is acknowledged once, by whoever opens or answers it first", async () => {
    const id = await place();
    await acknowledge(as("ORDER_MANAGER", undefined, "POST"), params({ id }));
    await acknowledge(as("RESTAURANT_MANAGER", undefined, "POST"), params({ id }));
    const row = await db().order.findUniqueOrThrow({ where: { id }, include: { acknowledgedBy: true } });
    expect(row.acknowledgedBy?.roleKey).toBe("ORDER_MANAGER");
    const answered = await place();
    expect((await move("ORDER_MANAGER", answered, "RECEIVED", "ACCEPTED")).data.acknowledged).toBe(true);
  });

  it("marks a delivery ready without telling the customer it left", async () => {
    const id = await place();
    const markReady = async (who: RoleKey) => read(await ready(as(who, undefined, "POST"), params({ id })));
    expect((await markReady("KITCHEN_STAFF")).error.code).toBe("STATUS_CONFLICT");
    await move("ORDER_MANAGER", id, "RECEIVED", "ACCEPTED");
    await move("KITCHEN_STAFF", id, "ACCEPTED", "PREPARING");
    const results = await Promise.all([markReady("KITCHEN_STAFF"), markReady("ORDER_MANAGER")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const { data } = await read(await getOrder(as("DELIVERY_MANAGER"), params({ id })));
    expect(data).toMatchObject({ status: "READY", canMarkReady: false, nextStatuses: ["OUT_FOR_DELIVERY"] });
    expect(data.readyAt).not.toBeNull();
    expect(data.history.at(-1)).toMatchObject({ status: "READY", at: data.readyAt });
    expect((await move("DELIVERY_MANAGER", id, "READY", "COMPLETED")).error.code).toBe("INVALID_TRANSITION");
    expect((await move("DELIVERY_MANAGER", id, "READY", "OUT_FOR_DELIVERY")).status).toBe(200);
  });

  it("moves a pickup to ready for pickup", async () => {
    const id = await place(pickup);
    await move("ORDER_MANAGER", id, "RECEIVED", "ACCEPTED");
    await move("KITCHEN_STAFF", id, "ACCEPTED", "PREPARING");
    const { data } = await read(await ready(as("KITCHEN_STAFF", undefined, "POST"), params({ id })));
    expect(data.status).toBe("READY");
    expect((await move("SUPER_ADMIN", id, "READY", "OUT_FOR_DELIVERY")).error.code).toBe("INVALID_TRANSITION");
  });

  it("needs a reason to reject or cancel, and keeps it", async () => {
    const id = await place();
    const refused = await move("ORDER_MANAGER", id, "RECEIVED", "REJECTED", "  ");
    expect(refused.status).toBe(422);
    expect(refused.error.details.fields[0].field).toBe("note");
    const done = await move("ORDER_MANAGER", id, "RECEIVED", "REJECTED", "Outside our area");
    expect(done.data.history.at(-1)).toMatchObject({ status: "REJECTED", note: "Outside our area", by: "Test ORDER_MANAGER" });
  });

  it("lets one of five people accept", async () => {
    const id = await place();
    const tries = await Promise.all(
      Array.from({ length: 5 }, (_, i) => move(i % 2 ? "ORDER_MANAGER" : "SUPER_ADMIN", id, "RECEIVED", "ACCEPTED")),
    );
    expect(tries.map((t) => t.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await db().orderStatusHistory.count({ where: { orderId: id, toStatus: "ACCEPTED" } })).toBe(1);
  });

  it("finds orders by reference, number and name, for staff who may", async () => {
    const id = await place({ ...pickup, customer: { name: "Zubaida Khan", phone: "0311 7654321" } });
    const { reference } = await db().order.findUniqueOrThrow({ where: { id } });
    const find = async (who: RoleKey, body: object) =>
      (await read(await search(as(who, body), {}))).data.orders.map((o: { id: string }) => o.id);
    for (const q of [reference.toLowerCase(), reference.slice(4), "0311 7654321", "+92 311 7654321", "zubaida"])
      expect(await find("ORDER_MANAGER", { q })).toEqual([id]);
    await move("ORDER_MANAGER", id, "RECEIVED", "ACCEPTED");
    expect(await find("KITCHEN_STAFF", { q: "zubaida" })).toEqual([]);
    expect(await find("KITCHEN_STAFF", { q: "7654321" })).toEqual([]);
    expect(await find("ORDER_MANAGER", { q: "zubaida", from: today(), to: today(), mode: "pickup" })).toEqual([id]);
    expect(await find("ORDER_MANAGER", { q: "zubaida", to: "2020-01-01" })).toEqual([]);
    expect(await find("ORDER_MANAGER", { q: "zubaida", mode: "delivery" })).toEqual([]);
  });
});

describe("emergency controls", () => {
  const control = async (body: unknown) => read(await setOrdering(as("RESTAURANT_MANAGER", body, "PATCH"), {}));

  it("pauses delivery and pickup separately, at the server", async () => {
    expect((await control({ deliveryPaused: true })).data).toMatchObject({ live: true, deliveryPaused: true, pickupPaused: false });
    expect((await post(deliveryOrder)).error.code).toBe("DELIVERY_UNAVAILABLE");
    expect((await post(pickup)).status).toBe(201);
    await control({ deliveryPaused: false, pickupPaused: true });
    expect((await post(pickup)).error.code).toBe("PICKUP_UNAVAILABLE");
    expect((await post(deliveryOrder)).status).toBe(201);
    await control({ pickupPaused: false });
  });

  it("stops everything, with the café's words, while the menu stays up", async () => {
    await control({ enabled: false, pauseMessage: "Back at 7 pm" });
    expect((await post(pickup)).error).toMatchObject({ code: "ORDERING_OFF", message: "Back at 7 pm" });
    expect((await loadStorefront()).products.length).toBe(45);
    await control({ enabled: true });
    expect((await post(pickup)).status).toBe(201);
    expect((await control({})).status).toBe(422);
  });

  it("can't open with settings missing, and closes itself if they go missing", async () => {
    await change("RESTAURANT_MANAGER", { hours: [] });
    expect((await post(pickup)).error.code).toBe("ORDERING_OFF");
    await control({ enabled: false });
    const refused = await control({ enabled: true });
    expect(refused.error).toMatchObject({ code: "NOT_READY", details: { missing: ["Opening hours"] } });
    await openRestaurant();
  });
});

describe("restaurant settings", () => {
  const always = Array.from({ length: 7 }, (_, day) => ({ day, opensAt: 0, closesAt: 0 }));
  const zone = { name: "Gajju Matta", minimumOrder: 0, deliveryMinutes: null, charges: [{ from: 0, fee: 5000 }] };

  it("accepts split and past-midnight hours, and refuses overlaps", async () => {
    const hours = (list: number[][]) => ({ hours: list.map(([day, opensAt, closesAt]) => ({ day, opensAt, closesAt })) });
    expect((await change("SUPER_ADMIN", hours([[1, 720, 900], [1, 1080, 120], [2, 720, 0]]))).status).toBe(200);
    expect((await change("SUPER_ADMIN", hours([[1, 720, 900], [1, 840, 960]]))).status).toBe(422);
    expect((await change("SUPER_ADMIN", hours([[1, 1080, 120], [2, 60, 900]]))).status).toBe(422);
    // Saturday night into Sunday morning
    expect((await change("SUPER_ADMIN", hours([[6, 1080, 120], [0, 60, 900]]))).status).toBe(422);
    await change("SUPER_ADMIN", { hours: always });
  });

  it("checks delivery areas and never deletes one", async () => {
    const zones = async (list: object[]) => change("RESTAURANT_MANAGER", { zones: list });
    expect((await zones([zone, { ...zone, name: "gajju matta" }])).status).toBe(422);
    expect((await zones([{ ...zone, charges: [{ from: 100_000, fee: 0 }] }])).status).toBe(422);
    expect((await zones([{ ...zone, charges: [{ from: 0, fee: 1 }] }])).status).toBe(422);
    const saved = await zones([zone]);
    expect(saved.data.config.zones).toEqual([{ ...zone, id: "gajju-matta" }]);
    expect(await db().deliveryZone.count({ where: { active: false } })).toBe(1);
    expect((await post(deliveryOrder)).error.code).toBe("ZONE_UNSUPPORTED");
    await openRestaurant();
  });

  it("lists what is done and what is missing", async () => {
    const before = (await read(await settings(as("SUPER_ADMIN"), {}))).data.checklist;
    expect(before.filter((c: { required: boolean }) => c.required).every((c: { done: boolean }) => c.done)).toBe(true);
    expect(before.find((c: { label: string }) => c.label.startsWith("Product photos"))).toMatchObject({ label: "Product photos (38 missing)", done: false });
    const { data } = await change("SUPER_ADMIN", {
      policies: { cancellationPolicy: "Line one\nLine two", refundPolicy: "", retentionDays: null },
    });
    expect(data.config.policies).toEqual({ cancellationPolicy: "Line one\nLine two", refundPolicy: null, retentionDays: null });
    expect(data.checklist.find((c: { label: string }) => c.label === "Cancellation policy").done).toBe(true);
  });

  it("removes old customer details only after the period the café chose", async () => {
    const old = await place({ ...pickup, customer: { name: "Old Customer", phone: "0322 1111111" }, instructions: "For Old Customer" });
    const open = await place({ ...pickup, customer: { name: "Open Customer", phone: "0322 2222222" } });
    await complete(old, "pickup");
    const past = new Date(Date.now() - 40 * 86_400_000);
    await db().order.updateMany({ where: { id: { in: [old, open] } }, data: { placedAt: past } });
    await db().customer.updateMany({ data: { createdAt: past } });
    expect(await runRetention()).toBe(0);
    await change("SUPER_ADMIN", { policies: { cancellationPolicy: null, refundPolicy: null, retentionDays: 30 } });
    expect((await Promise.all([runRetention(), runRetention()])).sort()).toEqual([0, 1]);
    const row = await db().order.findUniqueOrThrow({ where: { id: old }, include: { customer: true } });
    expect(row).toMatchObject({ customerName: "Removed", customerPhone: "Removed", instructions: null, totalMinor: 59_700 });
    expect(row.customer.phone).not.toContain("1111111");
    expect((await db().order.findUniqueOrThrow({ where: { id: open } })).customerName).toBe("Open Customer");
    expect(await db().customer.count({ where: { phone: "+923001234567" } })).toBe(1);
  });
});

describe("menu", () => {
  const edit = async (slug: string, body: unknown) =>
    read(await setProduct(as("RESTAURANT_MANAGER", body, "PATCH"), params({ id: slug })));

  it("changes prices for new orders and leaves old ones alone", async () => {
    const id = await place();
    expect((await edit("plain-fries", { pricing: { kind: "single", price: 25_000 } })).data.price).toBe(25_000);
    expect((await product("plain-fries"))?.basePrice).toBe(25_000);
    expect((await post(deliveryOrder)).error.code).toBe("TOTAL_CHANGED");
    const old = await read(await getOrder(as("ORDER_MANAGER"), params({ id })));
    expect(old.data).toMatchObject({ items: [{ lineTotal: 59_700 }], totals: { total: 69_700 } });
    const entry = await db().activityLog.findFirstOrThrow({ where: { action: "menu.product" }, orderBy: { createdAt: "desc" } });
    expect(entry.metadata).toEqual({ from: { price: 19_900 }, to: { price: 25_000 } });
    await edit("plain-fries", { pricing: { kind: "single", price: 19_900 } });
  });

  it("edits text, options and the featured mark", async () => {
    const pizza = (await loadStorefront()).products.find((p) => p.type === "size")!;
    const sizes = (first: number) => ({
      kind: "size",
      options: pizza.variants.map((v, i) => ({ id: v.id, name: v.name, detail: v.detail, price: i === 0 ? first : v.price })),
    });
    const { data } = await edit(pizza.id, { name: "Renamed Pizza", description: "", featured: true, pricing: sizes(99_900) });
    expect(data).toMatchObject({ name: "Renamed Pizza", description: null, featured: true });
    expect((await product(pizza.id))?.variants[0]?.price).toBe(99_900);
    await edit(pizza.id, { name: pizza.name, description: pizza.description, featured: pizza.featured, pricing: sizes(pizza.variants[0]!.price) });
    expect(await product(pizza.id)).toEqual(pizza);
  });

  it("refuses bad edits", async () => {
    const pizza = (await loadStorefront()).products.find((p) => p.type === "size")!;
    const single = (price: number) => ({ pricing: { kind: "single", price } });
    const options = (list: object[]) => ({ pricing: { kind: "size", options: list } });
    const small = { name: "Small", price: 10_000 };
    for (const body of [
      single(0), single(19_950), { name: " " }, { slug: "other" }, { active: true, archived: true },
      options([small]), options([small, { ...small, name: "small" }]), options([small, { name: "", price: 10_000 }]),
    ])
      expect((await edit("plain-fries", body)).status).toBe(422);
    expect((await edit(pizza.id, options([{ ...small, id: "nothing" }, { ...small, name: "Big" }]))).error.code).toBe("MENU_CHANGED");
    expect((await edit("plain-fries", { category: "nowhere" })).status).toBe(404);
    expect((await edit("nothing", { featured: true })).status).toBe(404);
  });

  it("hides a category and reorders them", async () => {
    const context = params({ slug: "starters" });
    await setCategory(as("SUPER_ADMIN", { active: false }, "PATCH"), context);
    expect(await product("plain-fries")).toBeUndefined();
    await setCategory(as("SUPER_ADMIN", { active: true }, "PATCH"), context);
    const slugs = (await read(await menu(as("SUPER_ADMIN"), {}))).data.categories.map((c: { slug: string }) => c.slug);
    const put = async (list: string[]) => setCategoryOrder(as("SUPER_ADMIN", { slugs: list }, "PUT"), {});
    expect((await put(slugs.slice(1))).status).toBe(409);
    expect((await put([...slugs].reverse())).status).toBe(200);
    expect((await loadStorefront()).categories[0]?.slug).toBe(slugs.at(-1));
    await put(slugs);
  });

  it("stays editable while sold out", async () => {
    const context = params({ id: "plain-fries" });
    await setAvailability(as("KITCHEN_STAFF", { available: false }, "PATCH"), context);
    const row = (await read(await menu(as("KITCHEN_STAFF"), {}))).data.products.find((p: { id: string }) => p.id === "plain-fries");
    expect(row).toMatchObject({ available: false, orderable: false });
    await setAvailability(as("KITCHEN_STAFF", { available: true }, "PATCH"), context);
  });
});

describe("photos", () => {
  const picture = (width = 1000, height = 800) =>
    sharp({ create: { width, height, channels: 4, background: { r: 200, g: 120, b: 20, alpha: 0.5 } } });
  const upload = (bytes: Uint8Array<ArrayBuffer> | string) =>
    new Request(`${site.url}/`, {
      method: "PUT",
      headers: { ...staff.RESTAURANT_MANAGER, host: "localhost:3000", origin: "http://localhost:3000", "content-type": "image/png" },
      body: bytes,
    });
  const fries = params({ id: "loaded-fries" });

  it("stores a clean copy and shows it to customers", async () => {
    const target = (await loadStorefront()).products.find((p) => !p.image)!;
    const context = params({ id: target.id });
    const png = new Uint8Array(await picture(2400, 1800).withExif({ IFD0: { Copyright: "secret-place" } }).png().toBuffer());
    const { status, data } = await read(await setImage(upload(png), context));
    expect(status).toBe(200);
    expect(data.image).toMatch(/^\/media\/[0-9a-f]{32}\.webp$/);
    expect((await product(target.id))?.image).toEqual({ src: data.image, alt: target.name });
    const file = data.image.split("/").pop() as string;
    const response = await media(request(data.image), params({ file }));
    expect(response.headers.get("cache-control")).toContain("immutable");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: 1600, height: 1200, hasAlpha: true });
    expect(bytes.includes("secret-place")).toBe(false);
    await removeImage(as("SUPER_ADMIN", undefined, "DELETE"), context);
    expect((await product(target.id))?.image).toBeNull();
  });

  it("refuses anything that isn't a usable photo", async () => {
    const attempts = [
      "",
      "not a photo",
      '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><script>alert(1)</script></svg>',
      new Uint8Array(await picture(300, 900).png().toBuffer()),
      new Uint8Array(await picture().gif().toBuffer()),
    ];
    for (const a of attempts) expect((await setImage(upload(a), fries)).status).toBe(422);
    expect((await setImage(upload(new Uint8Array(4 * 1024 * 1024 + 1)), fries)).status).toBe(413);
    expect((await media(request("/"), params({ file: "../../.env" }))).status).toBe(404);
  });
});

describe("staff accounts", () => {
  const person = { name: "New Person", email: "New.Person@example.test", role: "ORDER_MANAGER" };
  const login = async (password: string, email = "new.person@example.test") =>
    authPost(request("/api/auth/sign-in/email", { body: { email, password } }));
  const setup = async (token: string, password = "their own password") =>
    read(await setupPassword(request("/", { body: { token, password } }), {}));

  it("invites someone who picks their own password, once", async () => {
    const { status, data } = await read(await invite(as("SUPER_ADMIN", person), {}));
    expect(status).toBe(201);
    expect((await read(await invite(as("SUPER_ADMIN", person), {}))).error.code).toBe("EMAIL_TAKEN");
    const listed = await read(await staffList(as("SUPER_ADMIN"), {}));
    expect(listed.data.staff.find((s: { id: string }) => s.id === data.id)).toMatchObject({ pending: true, email: "new.person@example.test" });
    expect(JSON.stringify(listed.data)).not.toMatch(/password"|token|scrypt/i);
    expect(JSON.stringify(await db().adminVerification.findMany())).not.toContain(data.setupToken);

    expect((await setup(data.setupToken, "short")).status).toBe(422);
    expect((await setup("x".repeat(43))).error.code).toBe("LINK_EXPIRED");
    const both = await Promise.all([setup(data.setupToken), setup(data.setupToken, "another password")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 410]);
    const worked = both[0]!.status === 200 ? "their own password" : "another password";
    expect((await login(worked)).status).toBe(200);

    const fresh = await read(await setupLink(as("SUPER_ADMIN", undefined, "POST"), params({ id: data.id })));
    const second = await read(await setupLink(as("SUPER_ADMIN", undefined, "POST"), params({ id: data.id })));
    expect((await setup(fresh.data.setupToken)).status).toBe(410);
    await db().adminVerification.updateMany({ data: { expiresAt: new Date(0) } });
    expect((await setup(second.data.setupToken)).status).toBe(410);
  });

  it("doesn't count an invited manager as someone who can take orders", async () => {
    await db().adminUser.updateMany({ where: { email: { not: "kitchen_staff@example.test" } }, data: { active: false } });
    await db().adminUser.create({ data: { id: "waiting", name: "Waiting", email: "waiting@example.test", roleKey: "ORDER_MANAGER" } });
    expect((await loadStorefront()).ordering.live).toBe(false);
    await db().adminUser.updateMany({ data: { active: true } });
    expect((await loadStorefront()).ordering.live).toBe(true);
  });

  it("stops people changing their own access, and keeps a Super Admin", async () => {
    const idOf = async (role: RoleKey) => (await db().adminUser.findUniqueOrThrow({ where: { email: `${role.toLowerCase()}@example.test` } })).id;
    const edit = async (session: Session, id: string, body: object) =>
      read(await changeStaff(request("/", { method: "PATCH", headers: session, body }), params({ id })));
    const own = await idOf("SUPER_ADMIN");
    const manager = await idOf("RESTAURANT_MANAGER");
    expect((await edit(staff.SUPER_ADMIN, own, { role: "KITCHEN_STAFF" })).error.code).toBe("OWN_ACCOUNT");
    expect((await edit(staff.RESTAURANT_MANAGER, manager, { role: "SUPER_ADMIN" })).status).toBe(403);
    expect((await edit(staff.SUPER_ADMIN, manager, { role: "OWNER" })).status).toBe(422);

    // Two Super Admins remove each other at the same moment.
    expect((await edit(staff.SUPER_ADMIN, manager, { role: "SUPER_ADMIN" })).status).toBe(200);
    const both = await Promise.all([
      edit(staff.SUPER_ADMIN, manager, { active: false }),
      edit(staff.RESTAURANT_MANAGER, own, { active: false }),
    ]);
    expect(both.filter((r) => r.status === 200).length).toBe(1);
    expect(await db().adminUser.count({ where: { roleKey: "SUPER_ADMIN", active: true } })).toBe(1);
    await db().adminUser.updateMany({ data: { active: true } });
    await db().adminUser.update({ where: { id: manager }, data: { roleKey: "RESTAURANT_MANAGER" } });
    staff.SUPER_ADMIN = await signIn("SUPER_ADMIN");
    staff.RESTAURANT_MANAGER = await signIn("RESTAURANT_MANAGER");
  });

  it("changes your own password only with the current one", async () => {
    const attempt = async (currentPassword: string) =>
      (await authPost(request("/api/auth/change-password", {
        headers: staff.DELIVERY_MANAGER,
        body: { currentPassword, newPassword: "a brand new password", revokeOtherSessions: true },
      }))).status;
    expect(await attempt("wrong password!")).toBeGreaterThanOrEqual(400);
    expect(await attempt(PASSWORD)).toBe(200);
    expect((await login("a brand new password", "delivery_manager@example.test")).status).toBe(200);
  });
});

describe("admin menu", () => {
  const menuFor = (role: RoleKey) =>
    sectionsFor((p) => (roleDefinitions[role].permissions as string[]).includes(p)).map((s) => s.label);

  it("shows each role only the sections it may open", () => {
    const everything = [
      "Overview", "Online Orders", "Products & Categories", "Deals & Promotions", "Customers",
      "Website Content", "Delivery Settings", "Restaurant Settings",
    ];
    expect(menuFor("SUPER_ADMIN")).toEqual(everything);
    expect(menuFor("RESTAURANT_MANAGER")).toEqual(everything);
    expect(menuFor("ORDER_MANAGER")).toEqual(["Overview", "Online Orders", "Products & Categories", "Customers"]);
    expect(menuFor("DELIVERY_MANAGER")).toEqual(["Overview", "Online Orders", "Customers"]);
    expect(menuFor("KITCHEN_STAFF")).toEqual(["Products & Categories"]);
  });

  it("keeps every page reachable, apart from the kitchen's own screen", () => {
    const listed: string[] = adminSections.flatMap((s) => [...s.pages]);
    expect(adminPages.map((p) => p.href).filter((h) => !listed.includes(h))).toEqual(["/admin/kitchen"]);
    expect(new Set(listed).size).toBe(listed.length);
  });
});

describe("overview and reports", () => {
  it("counts what the website shows and who has ordered", async () => {
    const see = async () => (await read(await overview(as("SUPER_ADMIN"), {}))).data;
    const before = await see();
    expect(before.website).toMatchObject({ products: 45, soldOut: 0, categories: 10, hiddenCategories: 0, liveDeals: 0, activePromoCodes: 0 });

    const starters = await db().product.count({ where: { active: true, category: { slug: "starters" } } });
    await setCategory(as("SUPER_ADMIN", { active: false }, "PATCH"), params({ slug: "starters" }));
    const burger = await db().product.findFirstOrThrow({ where: { category: { slug: "burgers" } } });
    await db().product.update({ where: { id: burger.id }, data: { available: false } });
    const hour = 3_600_000;
    const [past, future] = [new Date(Date.now() - hour), new Date(Date.now() + hour)];
    await db().deal.createMany({
      data: [
        { slug: "live", title: "Live", productId: burger.id, active: true },
        { slug: "draft", title: "Draft", productId: burger.id },
        { slug: "ended", title: "Ended", productId: burger.id, active: true, endsAt: past },
      ],
    });
    await db().promoCode.createMany({
      data: [
        { code: "LIVE", type: "PERCENT", value: 10, active: true },
        { code: "OFF", type: "PERCENT", value: 10 },
        { code: "LATER", type: "PERCENT", value: 10, active: true, startsAt: future },
        { code: "USEDUP", type: "PERCENT", value: 10, active: true, usageLimit: 1, usedCount: 1 },
      ],
    });
    await db().customer.create({ data: { phone: "+923330000001", name: "Fresh Person" } });
    await db().customer.create({ data: { phone: "+923330000002", name: "Old Person", createdAt: new Date("2025-01-01") } });
    await db().customer.create({ data: { phone: "removed-1", name: "Removed" } });

    const after = await see();
    expect(after.website).toMatchObject({
      products: 45 - starters, soldOut: 1, categories: 9, hiddenCategories: 1, liveDeals: 1, activePromoCodes: 1,
    });
    expect(after.customers).toEqual({ total: before.customers.total + 2, lastWeek: before.customers.lastWeek + 1 });
    expect(JSON.stringify(after.customers)).not.toMatch(/Person|92333/);

    await db().deal.deleteMany();
    await db().promoCode.deleteMany();
    await db().customer.deleteMany({ where: { orders: { none: {} } } });
    await db().product.update({ where: { id: burger.id }, data: { available: true } });
    await setCategory(as("SUPER_ADMIN", { active: true }, "PATCH"), params({ slug: "starters" }));
  });

  it("counts only completed orders as sales", async () => {
    await db().$executeRaw`TRUNCATE orders CASCADE`;
    const [open, cancelled, delivered, collected] = [await place(), await place(), await place(), await place(pickup)];
    await move("SUPER_ADMIN", cancelled, "RECEIVED", "CANCELLED", "Customer called");
    await complete(delivered, "delivery");
    await complete(collected, "pickup");
    await setPayment(as("SUPER_ADMIN", { status: "PAID" }, "PATCH"), params({ id: collected }));
    // Only the test database contains offline orders. Neither a sale nor
    // a cancellation, refund or outstanding payment may leak into reports.
    const offline = [await place(), await place(), await place(), await place()];
    await complete(offline[0]!, "delivery");
    await complete(offline[1]!, "delivery");
    await setPayment(as("SUPER_ADMIN", { status: "PAID" }, "PATCH"), params({ id: offline[1]! }));
    await setPayment(as("SUPER_ADMIN", { status: "REFUNDED" }, "PATCH"), params({ id: offline[1]! }));
    await move("SUPER_ADMIN", offline[2]!, "RECEIVED", "CANCELLED", "Offline cancellation");
    await db().order.updateMany({ where: { id: { in: offline } }, data: { source: "POS" } });

    const { data } = await read(await overview(as("RESTAURANT_MANAGER"), {}));
    expect(data).toMatchObject({
      open: { new: 1, accepted: 0, preparing: 0, ready: 0, outForDelivery: 0 },
      openAmount: 69_700,
      today: { placed: 4, completed: 2, cancelled: 1, rejected: 0 },
      sales: { today: 129_400, unrecordedCash: { count: 1, amount: 69_700 } },
    });
    expect(data.sales.days).toHaveLength(14);
    expect(data.recent[0].id).toBe(collected);
    expect((await read(await overview(as("ORDER_MANAGER"), {}))).data.sales).toBeNull();

    const range = `/?from=${today()}&to=${today()}`;
    const result = (await read(await report(as("SUPER_ADMIN", undefined, "GET", range), {}))).data;
    expect(result.averageOrderValue).toBe(64_700);
    expect(result.placedByMode).toEqual({ delivery: 3, pickup: 1 });
    expect(result.hours.reduce((n: number, h: { sales: number }) => n + h.sales, 0)).toBe(129_400);
    expect(result.hours.reduce((n: number, h: { placed: number }) => n + h.placed, 0)).toBe(4);
    expect(result.totals).toEqual({
      placed: 4, completed: 2, cancelled: 1, rejected: 0, sales: 129_400,
      itemSales: 119_400, discounts: 0, deliveryCharges: 10_000, refunds: 0,
    });
    expect(result.bestSellers).toEqual([{ name: "Plain Fries", category: expect.any(String), quantity: 6, sales: 119_400 }]);
    expect(result.categories[0]).toMatchObject({ quantity: 6, sales: 119_400 });
    expect(result.modes).toEqual([{ mode: "delivery", orders: 1, sales: 69_700 }, { mode: "pickup", orders: 1, sales: 59_700 }]);
    expect(result.cash).toEqual([
      { method: "CASH_AT_PICKUP", recorded: 1, recordedAmount: 59_700, open: 0, openAmount: 0 },
      { method: "CASH_ON_DELIVERY", recorded: 0, recordedAmount: 0, open: 1, openAmount: 69_700 },
    ]);
    expect(open).toBeTruthy();
    const empty = (await read(await report(as("SUPER_ADMIN", undefined, "GET", "/?from=2020-02-28&to=2020-03-01"), {}))).data;
    expect(empty.days.map((d: { day: string }) => d.day)).toEqual(["2020-02-28", "2020-02-29", "2020-03-01"]);
    expect(empty.totals.sales).toBe(0);
    expect(empty.averageOrderValue).toBeNull();
    expect(empty.placedByMode).toEqual({ delivery: 0, pickup: 0 });
    expect(empty.bestSellers).toEqual([]);
    expect((await report(as("SUPER_ADMIN", undefined, "GET", "/?from=2026-02-02&to=2026-02-01"), {})).status).toBe(422);
  });

  it("uses the Lahore placement day for order mix and completion day for sales", async () => {
    await db().$executeRaw`TRUNCATE orders CASCADE`;
    const id = await place(pickup);
    await db().order.update({ where: { id }, data: { placedAt: new Date("2024-02-29T18:59:59Z") } });
    await complete(id, "pickup");
    const fetchReport = async (day: string) =>
      (await read(await report(as("SUPER_ADMIN", undefined, "GET", `/?from=${day}&to=${day}`), {}))).data;
    const placed = await fetchReport("2024-02-29");
    expect(placed.hours[23]).toMatchObject({ hour: 23, placed: 1, sales: 0 });
    expect(placed.placedByMode).toEqual({ delivery: 0, pickup: 1 });
    expect(placed.averageOrderValue).toBeNull();
    const completed = await fetchReport(today());
    expect(completed.totals).toMatchObject({ placed: 0, completed: 1, sales: 59_700 });
    expect(completed.averageOrderValue).toBe(59_700);
    expect(completed.placedByMode).toEqual({ delivery: 0, pickup: 0 });
  });
});
