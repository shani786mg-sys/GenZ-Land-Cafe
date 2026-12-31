// Run with npm run test:browser -- analytics. Orders only go to the isolated test server.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { B, D, b, mk, login, call, sql, wide, ok, tally, errors } from "./lib.mjs";

const p = await mk("owner");
await login(p, "owner@example.test");
const main = p.locator("main");
const period = name => main.getByRole("button", { name, exact: true });
const totals = main.locator("dl[aria-label='Online order totals']");
const value = name => totals.locator("div").filter({ has: p.getByText(name, { exact: true }) }).locator("dd").first();
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const scan = async label => {
  await p.evaluate(axe);
  const violations = await p.evaluate(async () => (await axe.run(document, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
  })).violations.map(v => [v.id, v.nodes[0].html]));
  ok(label, !violations.length, violations);
};
const capture = async name => {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: D + `analytics-${name}.png` });
};
const resize = async width => {
  await p.setViewportSize({ width, height: 960 });
  ok(`fits ${width}px`, (await wide(p)) <= 0, await wide(p));
};
await totals.waitFor();
await p.getByText("Ordering off", { exact: true }).first().waitFor();
ok("empty is not a zero average", (await value("Average order value").innerText()) === "—");
ok("empty trend has no fake points", !(await main.getByRole("slider").count()));
await scan("accessible empty dashboard");
await capture("empty");
await resize(390);
await capture("mobile");
await resize(1440);
sql("update restaurant_settings set ordering_enabled = true");

async function place(mode, productId, quantity, unitPrice, variantId = null) {
  const delivery = mode === "delivery";
  const response = await fetch(`${B}/api/v1/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: B, "Idempotency-Key": randomUUID() },
    body: JSON.stringify({
      mode, zoneId: delivery ? "test-zone" : null, address: delivery ? "House 1, Test Street" : "",
      addressDetails: "", instructions: "", customer: { name: "Test customer", phone: "03001234567" },
      paymentMethod: delivery ? "CASH_ON_DELIVERY" : "CASH_AT_PICKUP",
      items: [{ productId, variantId, quantity, addOnIds: [], instructions: "" }],
      expectedTotal: unitPrice * quantity + (delivery ? 10000 : 0),
    }),
  });
  const result = await response.json();
  if (!result.data) throw Error(JSON.stringify(result));
  return sql(`select id from orders where reference='${result.data.reference}'`);
}
async function move(id, ...statuses) {
  let expectedStatus = "RECEIVED";
  for (const status of statuses) {
    const result = await call(p, `/orders/${id}/status`, "PATCH", { expectedStatus, status, note: "Browser test" });
    if (result.status !== 200) throw Error(JSON.stringify(result));
    expectedStatus = status;
  }
}
const first = await place("delivery", "plain-fries", 3, 19900);
await value("Online orders").filter({ hasText: /^1$/ }).waitFor();
ok("open order updates count, not sales", (await value("Completed sales").innerText()) === "Rs 0");
await move(first, "ACCEPTED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "COMPLETED");
await move(await place("pickup", "broast", 1, 119900, "half"), "ACCEPTED", "PREPARING", "READY", "COMPLETED");
await move(await place("delivery", "plain-fries", 4, 19900), "CANCELLED");
await p.reload();
await totals.waitFor();
for (const [name, expected] of [["Completed sales", "Rs 1,896"], ["Online orders", "3"], ["Average order value", "Rs 948"], ["Cancelled orders", "1"]]) {
  const shown = await value(name).innerText();
  ok(name, shown === expected, shown);
}
const mix = await main.getByRole("region", { name: "Delivery vs pickup" }).innerText();
ok("mix includes all placements", mix.includes("67%") && mix.includes("33%"), mix);
const ranking = main.getByRole("region", { name: "Bestselling products" }).locator("li");
ok("ranked units exclude cancellations", (await ranking.count()) === 2 && /Plain Fries.*3 sold/s.test(await ranking.first().innerText()));
await capture("orders");
await scan("accessible populated dashboard");
await resize(320);
await resize(1440);
await period("Orders").click();
const plot = main.getByRole("slider", { name: "Orders by time" });
await plot.press("End");
ok("inspect latest order count", /3 orders/.test(await plot.getAttribute("aria-valuetext")));
await plot.press("Home");
ok("inspect start of week", /0 orders/.test(await plot.getAttribute("aria-valuetext")));
await period("Daily").click();
await main.getByText(/Hourly/).waitFor();
ok("hourly totals", await value("Completed sales").innerText() === "Rs 1,896");
await period("Monthly").click();
await totals.waitFor();
ok("month to date", await value("Online orders").innerText() === "3");
await period("Custom").click();
await main.getByLabel("From", { exact: true }).fill("");
ok("incomplete date prompts for both", await main.getByText("Choose both dates.").isVisible());
await main.getByLabel("From", { exact: true }).fill("2020-03-01");
await main.getByLabel("To", { exact: true }).fill("2020-02-29");
await main.getByText(/before the start/).waitFor();
ok("invalid range hides stale totals", !(await totals.count()));
await main.getByLabel("From", { exact: true }).fill("2020-02-28");
await totals.waitFor();
ok("custom range returns no sales", (await value("Completed sales").innerText()) === "Rs 0");
for (const width of [320, 390, 768, 1024, 1440]) await resize(width);
await period("Weekly").click();
await totals.waitFor();
await p.goto(B + "/admin/reports");
await main.getByText("Rs 948", { exact: true }).first().waitFor();
ok("report agrees", await main.getByText("Rs 1,896", { exact: true }).count() > 0);
ok("no script errors", !errors.length, errors);
tally();
await b.close();
