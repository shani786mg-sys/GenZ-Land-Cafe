import { randomUUID } from "node:crypto";
import { configureRestaurant } from "../scripts/configure-restaurant";
import { createAdmin } from "../scripts/create-admin";
import { seed } from "../prisma/seed";
import { dayNames } from "@/lib/hours";
import type { RoleKey } from "@/server/permissions";
import { db } from "@/server/db";
import { switchOrdering } from "@/server/ordering-switch";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { POST as createOrder } from "@/app/api/v1/orders/route";

const ORIGIN = "http://localhost:3000";
export const PASSWORD = "a long test password";

export async function resetDatabase() {
  const tables = await db().$queryRaw<{ name: string }[]>`
    SELECT quote_ident(tablename) AS name FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db().$executeRawUnsafe(`TRUNCATE ${tables.map((t) => t.name).join(", ")} CASCADE`);
  await seed();
}

/** Made-up settings. They exist only in the test database. */
export const testConfig = {
  branch: "kahna-nau",
  pickupEnabled: true,
  deliveryEnabled: true,
  preparationMinutes: 25,
  hours: [{ days: [...dayNames], opens: "00:00", closes: "00:00" }],
  deliveryZones: [
    {
      id: "test-zone",
      name: "Test Zone",
      minimumOrder: 500,
      deliveryMinutes: 20,
      charges: [
        { fromSubtotal: 0, fee: 100 },
        { fromSubtotal: 2000, fee: 0 },
      ],
    },
  ],
};

export async function openRestaurant(overrides: Partial<typeof testConfig> = {}) {
  await configureRestaurant({ ...testConfig, ...overrides });
  await switchOrdering({ enabled: true }, null);
}

let ip = 0;
/** A new address each time, so tests don't use up each other's rate limits. */
export const freshIp = () => `10.0.${(++ip >> 8) & 255}.${ip & 255}`;

export function request(
  path: string,
  { method, body, headers }: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  return new Request(`${ORIGIN}${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      host: "localhost:3000",
      origin: ORIGIN,
      "x-forwarded-for": freshIp(),
      ...(body !== undefined && { "content-type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- assertions check the shape */
export async function read(response: Response): Promise<{ status: number; data: any; error: any }> {
  const json = (await response.json()) as any;
  return { status: response.status, data: json.data, error: json.error };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const params = <T extends object>(p: T) => ({ params: Promise.resolve(p) });

export async function signIn(role: RoleKey) {
  const email = `${role.toLowerCase()}@example.test`;
  const existing = await db().adminUser.findUnique({ where: { email } });
  if (!existing) await createAdmin({ name: `Test ${role}`, email, role, password: PASSWORD });
  const response = await authPost(request("/api/auth/sign-in/email", { body: { email, password: PASSWORD } }));
  if (response.status !== 200) throw new Error(`Sign-in failed: ${response.status}`);
  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { cookie };
}

/** Plain Fries at Rs 199, three times, delivered for Rs 100: Rs 697 */
export const deliveryOrder = {
  customer: { name: "Test Customer", phone: "0300 1234567" },
  mode: "delivery",
  zoneId: "test-zone",
  address: "House 1, Test Street",
  addressDetails: "",
  instructions: "",
  paymentMethod: "CASH_ON_DELIVERY",
  items: [{ productId: "plain-fries", variantId: null, addOnIds: [], quantity: 3, instructions: "" }],
  expectedTotal: 69_700,
};

export const post = async (body: unknown, key: string = randomUUID()) =>
  read(await createOrder(request("/api/v1/orders", { body, headers: { "idempotency-key": key } }), {}));
