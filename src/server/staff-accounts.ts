import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { RoleKey, StaffList } from "@/lib/admin/types";
import { auth } from "@/server/auth";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { ApiError, notFound } from "@/server/http";
import { permissions, roles, type PermissionKey } from "@/server/permissions";

const LINK_HOURS = 48;
const hash = (token: string) => createHash("sha256").update(token).digest("base64url");
const identifier = (userId: string) => `password-setup:${userId}`;

export async function listStaff(): Promise<StaffList> {
  const rows = await db().adminUser.findMany({
    orderBy: [{ active: "desc" }, { createdAt: "asc" }],
    include: { accounts: { where: { password: { not: null } }, select: { id: true } } },
  });
  return {
    staff: rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.roleKey as RoleKey,
      active: u.active,
      pending: u.accounts.length === 0,
      createdAt: u.createdAt.toISOString(),
    })),
    roles: Object.entries(roles).map(([key, r]) => ({
      key: key as RoleKey,
      name: r.name,
      permissions: [...r.permissions],
    })),
    permissions: Object.entries(permissions).map(([key, description]) => ({
      key: key as PermissionKey,
      description,
    })),
  };
}

/** Only the hash is stored. The link works once and replaces any earlier one. */
async function newSetupToken(tx: Tx, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await tx.adminVerification.deleteMany({ where: { identifier: identifier(userId) } });
  await tx.adminVerification.create({
    data: {
      id: randomUUID(),
      identifier: identifier(userId),
      value: hash(token),
      expiresAt: new Date(Date.now() + LINK_HOURS * 3_600_000),
    },
  });
  return token;
}

const log = (tx: Tx, admin: Admin, action: string, entityId: string, metadata = {}) =>
  tx.activityLog.create({
    data: { adminUserId: admin.id, action, entityType: "admin_user", entityId, metadata },
  });

/** The new person chooses their own password, so nobody else ever knows it. */
export async function inviteStaff(admin: Admin, input: { name: string; email: string; role: RoleKey }) {
  try {
    return await db().$transaction(async (tx) => {
      const id = randomUUID();
      await tx.adminUser.create({
        data: { id, name: input.name, email: input.email, emailVerified: true, roleKey: input.role },
      });
      await log(tx, admin, "staff.created", id, { role: input.role });
      return { id, setupToken: await newSetupToken(tx, id), validHours: LINK_HOURS };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw new ApiError(409, "EMAIL_TAKEN", "An account with that email already exists.");
    throw error;
  }
}

/**
 * Nobody can change their own role or access. Super Admin rows are locked first,
 * so two of them removing each other at the same moment can't leave none.
 */
export async function changeStaff(
  admin: Admin,
  id: string,
  change: { role?: RoleKey; active?: boolean },
) {
  if (id === admin.id)
    throw new ApiError(403, "OWN_ACCOUNT", "You can't change your own role or access.");
  await db().$transaction(async (tx) => {
    const supers = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM admin_users WHERE role_key = 'SUPER_ADMIN' AND active ORDER BY id FOR UPDATE`;
    if (!supers.some((s) => s.id === admin.id))
      throw new ApiError(403, "FORBIDDEN", "Your role can't do this.");
    const user = await tx.adminUser.findUnique({ where: { id } });
    if (!user) throw notFound("That account");
    await tx.adminUser.update({ where: { id }, data: { roleKey: change.role, active: change.active } });
    if (change.active === false) {
      await tx.adminSession.deleteMany({ where: { userId: id } });
      await tx.adminVerification.deleteMany({ where: { identifier: identifier(id) } });
    }
    if (change.role && change.role !== user.roleKey)
      await log(tx, admin, "staff.role", id, { from: user.roleKey, to: change.role });
    if (change.active !== undefined && change.active !== user.active)
      await log(tx, admin, change.active ? "staff.activated" : "staff.deactivated", id);
  });
}

/** For a lost link or a forgotten password. The old password works until it's used. */
export async function newSetupLink(admin: Admin, id: string) {
  if (id === admin.id)
    throw new ApiError(403, "OWN_ACCOUNT", "Change your own password from the account menu.");
  return db().$transaction(async (tx) => {
    const user = await tx.adminUser.findUnique({ where: { id } });
    if (!user) throw notFound("That account");
    if (!user.active) throw new ApiError(409, "INACTIVE", "Activate the account first.");
    await log(tx, admin, "staff.setup_link", id);
    return { id, setupToken: await newSetupToken(tx, id), validHours: LINK_HOURS };
  });
}

export async function setPassword(token: string, password: string): Promise<{ email: string }> {
  const passwordHash = await (await auth().$context).password.hash(password);
  return db().$transaction(async (tx) => {
    const row = await tx.adminVerification.findFirst({
      where: { value: hash(token), identifier: { startsWith: identifier("") }, expiresAt: { gt: new Date() } },
    });
    const id = row?.identifier.slice(identifier("").length);
    // Deleting it decides the winner if the same link is used twice at once.
    const claimed = row ? await tx.adminVerification.deleteMany({ where: { id: row.id } }) : { count: 0 };
    const user = id && claimed.count === 1 ? await tx.adminUser.findUnique({ where: { id } }) : null;
    if (!user?.active)
      throw new ApiError(410, "LINK_EXPIRED", "This link has expired or was already used. Ask for a new one.");

    await tx.adminAccount.upsert({
      where: { providerId_accountId: { providerId: "credential", accountId: user.id } },
      create: { id: randomUUID(), userId: user.id, accountId: user.id, providerId: "credential", password: passwordHash },
      update: { password: passwordHash },
    });
    await tx.adminSession.deleteMany({ where: { userId: user.id } });
    await tx.activityLog.create({
      data: { adminUserId: user.id, action: "staff.password_set", entityType: "admin_user", entityId: user.id },
    });
    return { email: user.email };
  });
}
