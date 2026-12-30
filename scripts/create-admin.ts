/**
 * Creates a staff account. Asks for everything, so no password ever ends up in
 * the code, the shell history or an environment file.
 *
 *   npm run admin:create
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { z } from "zod";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { roles, type RoleKey } from "@/server/permissions";

export async function createAdmin(input: { name: string; email: string; role: string; password: string }) {
  const data = z
    .object({
      name: z.string().trim().min(2).max(80),
      email: z.email().trim().toLowerCase(),
      role: z.enum(Object.keys(roles) as [RoleKey, ...RoleKey[]]),
      password: z.string().min(12, "Use at least 12 characters").max(128),
    })
    .parse(input);
  const hash = await (await auth().$context).password.hash(data.password);
  const id = randomUUID();
  await db().adminUser.create({
    data: {
      id,
      name: data.name,
      email: data.email,
      emailVerified: true,
      roleKey: data.role,
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash },
      },
      activity: { create: { action: "staff.created", entityType: "admin_user", entityId: id } },
    },
  });
  return { id, email: data.email, role: data.role };
}

async function main() {
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal, so the password can be typed in.");
  let muted = false;
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const secret = async (question: string) => {
    process.stdout.write(question);
    muted = true;
    const answer = await rl.question("");
    muted = false;
    process.stdout.write("\n");
    return answer;
  };
  try {
    const name = await rl.question("Full name: ");
    const email = await rl.question("Email: ");
    const role = await rl.question(`Role (${Object.keys(roles).join(", ")}): `);
    const password = await secret("Password (12 characters or more, hidden): ");
    if (password !== (await secret("Password again: "))) throw new Error("The passwords don't match.");
    const admin = await createAdmin({ name, email, role: role.trim().toUpperCase(), password });
    console.log(`Created ${admin.email} as ${admin.role}.`);
  } finally {
    rl.close();
  }
}

if (process.argv[1]?.endsWith("create-admin.ts")) {
  main()
    .catch((error: unknown) => {
      console.error(
        error instanceof z.ZodError
          ? z.prettifyError(error)
          : (error as { code?: string }).code === "P2002"
            ? "An account with that email already exists."
            : error instanceof Error
              ? error.message
              : error,
      );
      process.exitCode = 1;
    })
    .finally(() => db().$disconnect());
}
