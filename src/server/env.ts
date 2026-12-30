import "server-only";
import { z } from "zod";

const secret = z.string().min(32, "must be at least 32 characters");

const schema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must be a PostgreSQL URL"),
  BETTER_AUTH_SECRET: secret,
  ORDER_TOKEN_SECRET: secret,
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  /** Header your host sets to the visitor's address. The last entry is used. */
  CLIENT_IP_HEADER: z.string().default("x-forwarded-for"),
  DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(5),
});

let cached: z.infer<typeof schema> | undefined;

/** Read on first use, so tooling can import modules without a full environment. */
export function env() {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    // Names and rules only: the values are secrets.
    const problems = result.error.issues.map((i) => `${i.path.join(".")} ${i.message}`);
    throw new Error(`Invalid environment: ${problems.join("; ")}. See .env.example.`);
  }
  return (cached = result.data);
}
