import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  // Read directly so `prisma generate` also works where no database is configured.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
