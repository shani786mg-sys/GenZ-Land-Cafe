// npm run test:browser -- checkout-radius. No direct writes to the test database.
import assert from "node:assert/strict";
import { B, b, call, errors, login, mk, wide } from "./lib.mjs";

try {
  const admin = await mk("admin");
  await login(admin, "owner@example.test");
  const toggle = admin.getByRole("switch", { name: "Online ordering", exact: true }).first();
  await toggle.waitFor();
  assert(await toggle.isDisabled());
  const hours = Array.from({ length: 7 }, (_, day) => ({ day, opensAt: 0, closesAt: 0 }));
  const configure = async (change) => {
    const result = await call(admin, "/settings", "PATCH", change);
    assert.equal(result.status, 200, JSON.stringify(result.body.error));
  };
  await configure({
    service: { deliveryEnabled: true, pickupEnabled: true, preparationMinutes: 45 },
    hours,
    zones: [{ name: "Kahna Nau", minimumOrder: 50000, deliveryMinutes: 0, charges: [{ from: 0, fee: 0 }] }],
  });
  await admin.goto(B + "/admin/delivery");
  await admin.getByLabel("Café latitude").fill("31.37");
  await admin.getByLabel("Café longitude").fill("74.37");
  await admin.getByLabel("Delivery radius, km").fill("5");
  await admin.getByRole("button", { name: "Save radius" }).click();
  await admin.getByText("Delivery radius saved.").waitFor();
  await admin.goto(B + "/admin");
  await toggle.click();
  await admin.getByText("Online ordering enabled.").waitFor();
  console.log("Admin configured 5 km coverage and enabled ordering");

  const customer = await mk("checkout", {
    viewport: { width: 390, height: 844 },
    permissions: ["geolocation"],
    geolocation: { latitude: 31.38, longitude: 74.37 },
  });
  const checkout = async (pickup) => {
    await customer.goto(B + "/menu/starters");
    await customer.getByRole("button", { name: "Add Plain Fries to cart" }).click();
    if (!pickup) await customer.getByRole("button", { name: "Add Saucy Wings to cart" }).click();
    await customer.goto(B + "/checkout");
    if (pickup) {
      await customer.locator("main").getByText("Pickup", { exact: true }).click();
    } else {
      await customer.fill("#address", "Test House 1, Test Street");
      await customer.fill("#delivery-pin", "31.5, 74.37");
      await customer.getByText(/outside our 5 km/).waitFor();
      assert(await customer.getByRole("button", { name: "Outside delivery area" }).isDisabled());
      await customer.getByRole("button", { name: "Use my location" }).click();
    }
    await customer.fill("#name", pickup ? "Test Pickup" : "Test Delivery");
    await customer.fill("#phone", "03001234567");
    await customer.getByText(`Estimated ${pickup ? "pickup" : "delivery"}: 45 minutes`).waitFor();
    assert(await wide(customer) <= 0, "checkout must fit the viewport");
    await customer.getByRole("button", { name: "Place order" }).click();
    await customer.waitForURL(/\/order\/GZ-/);
    return customer.url().split("/").pop();
  };
  const delivery = await checkout(false);
  const pickup = await checkout(true);
  await admin.goto(B + "/admin/orders");
  for (const [ref, payment] of [[delivery, "Cash on delivery"], [pickup, "Cash at pickup"]]) {
    const row = admin.locator("main tbody tr", { hasText: ref });
    await row.waitFor();
    assert.match(await row.innerText(), new RegExp(payment, "i"));
    assert.match(await row.innerText(), /Received/i);
    console.log("Online Orders verified:", ref, payment);
  }
  await admin.goto(B + "/admin/live");
  for (const ref of [delivery, pickup]) await admin.locator(`article[aria-label="Order ${ref}"]`).waitFor();

  await customer.goto(B + "/menu/starters");
  await customer.getByRole("button", { name: "Add Plain Fries to cart" }).click();
  await customer.goto(B + "/checkout");
  await configure({ hours: [{ day: (new Date().getUTCDay() + 3) % 7, opensAt: 600, closesAt: 900 }] });
  await customer.evaluate(() => window.dispatchEvent(new Event("focus")));
  await customer.getByText(/The café is closed right now/).waitFor();
  await admin.goto(B + "/admin");
  await toggle.click();
  await admin.getByText("All online orders are stopped.").waitFor();
  await customer.evaluate(() => window.dispatchEvent(new Event("focus")));
  await customer.getByRole("heading", { name: "Online ordering is paused" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Live Orders, closure, and admin pause verified");
} finally {
  await b.close();
}
