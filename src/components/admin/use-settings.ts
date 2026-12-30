"use client";

import { useState } from "react";
import { adminApi, failure, notify, useResource } from "@/lib/admin/client";
import { applyOrdering } from "@/lib/admin/live";
import type { RestaurantConfig, Settings } from "@/lib/admin/types";

/** Loads the settings and saves one part at a time. */
export function useSettings() {
  const { data, error, reload, set } = useResource<Settings>("/settings");
  const [saving, setSaving] = useState(false);
  /** Counts saves, so forms can start again from what the server kept */
  const [version, setVersion] = useState(0);

  const save = async (change: Partial<RestaurantConfig>, done: string): Promise<string | null> => {
    setSaving(true);
    const result = await adminApi<Settings>("/settings", { method: "PATCH", body: change });
    setSaving(false);
    if (!result.ok) return failure(result);
    set(result.data);
    setVersion((v) => v + 1);
    applyOrdering(result.data.ordering);
    notify(done);
    return null;
  };
  return { data, error, reload, save, saving, version };
}
export type SaveSettings = ReturnType<typeof useSettings>["save"];

/** "25" → 25, "" → null, anything else → undefined */
export function parseMinutes(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === "") return null;
  return /^\d{1,3}$/.test(clean) && Number(clean) > 0 && Number(clean) <= 600 ? Number(clean) : undefined;
}
