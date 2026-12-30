import "server-only";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { PermissionKey } from "@/server/permissions";

export interface Admin {
  id: string;
  name: string;
  role: string;
  permissions: ReadonlySet<PermissionKey>;
}

/**
 * Every staff endpoint starts here. The role is read from the database each time,
 * so a demotion or a disabled account takes effect on the next request.
 */
export async function requireAdmin(request: Request, permission?: PermissionKey): Promise<Admin> {
  const session = await auth().api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  });
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");

  const user = await db().adminUser.findUnique({
    where: { id: session.user.id },
    include: { role: { include: { permissions: true } } },
  });
  if (!user?.active) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");

  const admin: Admin = {
    id: user.id,
    name: user.name,
    role: user.roleKey,
    permissions: new Set(user.role.permissions.map((p) => p.permissionKey as PermissionKey)),
  };
  if (permission && !admin.permissions.has(permission))
    throw new ApiError(403, "FORBIDDEN", "Your role can't do this.");
  return admin;
}
