"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { createCatalog, type Catalog } from "@/lib/catalog";
import type { StorefrontData } from "@/lib/types";

const Context = createContext<{ catalog: Catalog; refresh: () => Promise<void> } | null>(null);

/** Shares the menu the server rendered with, so both sides show the same prices. */
export function CatalogProvider({ data, children }: { data: StorefrontData; children: ReactNode }) {
  // Belongs to the server data it replaced, so a newer page render wins again.
  const [live, setLive] = useState<{ replaces: StorefrontData; data: StorefrontData } | null>(null);
  const current = live?.replaces === data ? live.data : data;

  const refresh = useCallback(async () => {
    const result = await api<StorefrontData>("/storefront");
    if (result.ok) setLive({ replaces: data, data: result.data });
  }, [data]);

  const value = useMemo(() => ({ catalog: createCatalog(current), refresh }), [current, refresh]);
  return <Context value={value}>{children}</Context>;
}

function useContextValue() {
  const value = use(Context);
  if (!value) throw new Error("useCatalog needs CatalogProvider");
  return value;
}

export const useCatalog = () => useContextValue().catalog;
/** Fetches the live menu, for when the server says something has changed. */
export const useRefreshCatalog = () => useContextValue().refresh;
