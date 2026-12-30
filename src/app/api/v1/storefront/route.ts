import { ok, route } from "@/server/http";
import { loadStorefront } from "@/server/menu";

/** The live menu and ordering setup in one read. Refreshes an open tab. */
export const GET = route(async () => ok(await loadStorefront()));
