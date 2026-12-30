"use client";

import { KeyRound, LogOut, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/admin-context";
import { TextField } from "@/components/checkout/field";
import { button, iconButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { authRequest } from "@/lib/admin/auth-client";
import { notify } from "@/lib/admin/client";

const item =
  "flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-left font-semibold hover:bg-foreground/5 hover:text-primary";

export function AccountMenu() {
  const admin = useAdmin();
  const [changing, setChanging] = useState(false);

  const signOut = async () => {
    await authRequest("/sign-out", {});
    // A full page load, so nothing about orders or customers stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin/login");
  };

  return (
    <>
      <button type="button" popoverTarget="account-menu" aria-label="Your account" className={iconButton}>
        <UserRound size={22} aria-hidden />
      </button>
      <div id="account-menu" popover="auto" className="admin-popover w-72 p-2">
        <div className="border-b border-border px-3 pt-1 pb-3">
          <p className="font-bold">{admin.name}</p>
          <p className="text-sm break-all text-muted">{admin.email}</p>
          <p className="mt-1 text-sm text-primary">{admin.roleName}</p>
        </div>
        <button
          type="button"
          className={`${item} mt-2`}
          popoverTarget="account-menu"
          popoverTargetAction="hide"
          onClick={() => setChanging(true)}
        >
          <KeyRound size={18} aria-hidden />
          Change password
        </button>
        <button type="button" className={item} onClick={() => void signOut()}>
          <LogOut size={18} aria-hidden />
          Sign out
        </button>
      </div>
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </>
  );
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 12) return setError("Use at least 12 characters for the new password.");
    setBusy(true);
    const { status } = await authRequest("/change-password", {
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (status === 200) {
      notify("Password changed. Other devices are signed out.");
      return onClose();
    }
    setError(
      status === 429
        ? "Too many attempts. Wait five minutes and try again."
        : status === 0
          ? "We couldn't connect. Try again."
          : "Your current password isn't right.",
    );
  };

  return (
    <Sheet title="Change password" side="bottom" width="28rem" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-5 overflow-y-auto p-5">
        <TextField
          id="current-password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <TextField
          id="new-password"
          label="New password, 12 characters or more"
          type="password"
          autoComplete="new-password"
          value={next}
          error={error}
          onChange={(e) => {
            setNext(e.target.value);
            setError(undefined);
          }}
        />
        <button type="submit" disabled={busy} className={button("primary", "md", "w-full")}>
          {busy ? "Saving…" : "Change password"}
        </button>
      </form>
    </Sheet>
  );
}
