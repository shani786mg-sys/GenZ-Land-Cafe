import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/server/env";

const create = () =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: env().DATABASE_URL,
      max: env().DATABASE_POOL_SIZE,
      connectionTimeoutMillis: 5000,
    }),
    errorFormat: "minimal",
  });

type Db = ReturnType<typeof create>;
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

// Survives hot reloads in development, which would otherwise leak connections.
const holder = globalThis as unknown as { genzDb?: Db };

export const db = (): Db => (holder.genzDb ??= create());
