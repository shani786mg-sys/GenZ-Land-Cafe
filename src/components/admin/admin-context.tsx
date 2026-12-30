"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { startLive } from "@/lib/admin/live";
import { listenForFirstTap } from "@/lib/admin/sound";
import type { PermissionKey } from "@/lib/admin/types";
import type { AdminProfile } from "@/server/portal";

const Context = createContext<AdminProfile | null>(null);

export function useAdmin(): AdminProfile {
  const admin = useContext(Context);
  if (!admin) throw new Error("Used outside the staff portal");
  return admin;
}

/** Decides only what is shown. Every API checks the permission itself. */
export function useCan(): (permission: PermissionKey) => boolean {
  const { permissions } = useAdmin();
  return (permission) => permissions.includes(permission);
}

/** Keeps orders and alerts running on every staff page. */
export function AdminProvider({ admin, children }: { admin: AdminProfile; children: ReactNode }) {
  const permissions = admin.permissions.join();
  useEffect(() => startLive(permissions.split(",") as PermissionKey[]), [permissions]);
  useEffect(listenForFirstTap, []);
  return <Context value={admin}>{children}</Context>;
}
