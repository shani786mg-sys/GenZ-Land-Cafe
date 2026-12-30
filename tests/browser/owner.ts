import "dotenv/config";
import { createAdmin } from "../../scripts/create-admin";
import { db } from "@/server/db";

/** The first account for the browser tests. Refuses any other database. */
async function main() {
  if (new URL(process.env.DATABASE_URL ?? "").pathname !== "/genz_e2e") throw new Error("Wrong database");
  await createAdmin({ name: "Test Owner", email: "owner@example.test", role: "SUPER_ADMIN", password: "browser test password" });
  await db().$disconnect();
}
void main();
