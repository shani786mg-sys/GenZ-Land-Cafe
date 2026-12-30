"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { authRequest } from "@/lib/admin/auth-client";
import { failure } from "@/lib/admin/client";
import { api } from "@/lib/api";

const messages: Record<number, string> = {
  0: "We couldn't connect. Check your internet and try again.",
  401: "The email or password isn't right.",
  429: "Too many attempts. Wait five minutes and try again.",
};

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) return setError("Enter your email and password.");
    setBusy(true);
    const { status } = await authRequest("/sign-in/email", { email: email.trim(), password });
    if (status === 200) {
      // A full page load, so the server sees the new session everywhere.
      window.location.replace(next);
      return;
    }
    setBusy(false);
    setError(messages[status] ?? "Something went wrong on our side. Try again.");
  };

  return (
    <form method="post" onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
      <TextField
        id="email"
        label="Email"
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <TextField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={button("primary", "lg", "w-full")}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-sm text-muted">Forgot your password? Ask a Super Admin for a new link.</p>
    </form>
  );
}

const onHashChange = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
/** After the #, which browsers never send to a server, so it stays out of logs. */
const useToken = () =>
  useSyncExternalStore(
    onHashChange,
    () => window.location.hash.slice(1),
    () => null,
  );

export function SetPasswordForm() {
  const token = useToken();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState<string>();

  if (email)
    return (
      <div className="space-y-5">
        <p>
          Your password is set. Sign in as <span className="font-bold break-all">{email}</span>.
        </p>
        <Link href="/admin/login" className={button("primary", "lg", "w-full")}>
          Go to sign in
        </Link>
      </div>
    );
  if (token === "") return <p className="text-muted">This link is incomplete. Copy the whole link, or ask for a new one.</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 12) return setError("Use at least 12 characters.");
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    const result = await api<{ email: string }>("/admin/setup-password", { body: { token, password } });
    setBusy(false);
    if (result.ok) setEmail(result.data.email);
    else setError(failure(result));
  };
  return (
    <form method="post" onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
      <TextField
        id="password"
        label="Password, 12 characters or more"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <TextField
        id="again"
        label="Same password again"
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={(e) => setAgain(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={button("primary", "lg", "w-full")}>
        {busy ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
