import "dotenv/config";
import { execFileSync } from "node:child_process";

/** Brings the test database up to date, and refuses to touch any other. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL. See .env.example.");
  if (!/test/i.test(new URL(url).pathname))
    throw new Error('TEST_DATABASE_URL must name a database with "test" in it. Its data is erased.');
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
