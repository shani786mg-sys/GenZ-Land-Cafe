import "dotenv/config";
import { vi } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = "test-only-".repeat(5);
process.env.ORDER_TOKEN_SECRET = "also-test-only-".repeat(4);

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
