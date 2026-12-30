/**
 * npm run ordering                      shows whether ordering is live, and what is missing
 * npm run ordering -- on
 * npm run ordering -- off "Back on Saturday"
 */
import "dotenv/config";
import { db } from "@/server/db";
import { loadOrdering } from "@/server/ordering";
import { switchOrdering } from "@/server/ordering-switch";

const [command = "status", message] = process.argv.slice(2);

(async () => {
  if (command === "on") await switchOrdering({ enabled: true, pauseMessage: null }, null);
  else if (command === "off") await switchOrdering({ enabled: false, pauseMessage: message ?? null }, null);
  else if (command !== "status") throw new Error("Use: status, on, or off");
  const { info, missing } = await loadOrdering();
  console.log(`Online ordering is ${info.live ? "LIVE" : "off"}.`);
  if (missing.length > 0) console.log(`Still to set up:\n${missing.map((m) => `  - ${m}`).join("\n")}`);
  if (command !== "status") console.log("Pages pick this up within a minute. Checkout follows it at once.");
})()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db().$disconnect());
