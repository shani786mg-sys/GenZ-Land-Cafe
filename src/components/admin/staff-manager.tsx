"use client";

import { Check, Copy, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/admin-context";
import { Badge, Failed, Loading, PageHead, Panel, Select } from "@/components/admin/ui";
import { TextField } from "@/components/checkout/field";
import { button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { adminApi, failure, fieldErrors, notify, useResource } from "@/lib/admin/client";
import type { RoleKey, StaffList, StaffMember } from "@/lib/admin/types";

interface SetupLink {
  id: string;
  setupToken: string;
  validHours: number;
}

export function StaffManager() {
  const me = useAdmin();
  const { data, error, reload, set } = useResource<StaffList>("/staff");
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string; hours: number } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data)
    return (
      <>
        <PageHead title="Staff" />
        {error ? <Failed message={error} retry={reload} /> : <Loading />}
      </>
    );

  const roleName = (key: RoleKey) => data.roles.find((r) => r.key === key)?.name ?? key;
  const showLink = (name: string, result: SetupLink) =>
    setLink({ name, url: `${window.location.origin}/admin/set-password#${result.setupToken}`, hours: result.validHours });

  const change = async (person: StaffMember, body: { role?: RoleKey; active?: boolean }, done: string) => {
    setBusy(true);
    const result = await adminApi<StaffList>(`/staff/${person.id}`, { method: "PATCH", body });
    setBusy(false);
    if (!result.ok) {
      notify(failure(result), "bad");
      return reload();
    }
    set(result.data);
    notify(done);
  };

  const newLink = async (person: StaffMember) => {
    setBusy(true);
    const result = await adminApi<SetupLink>(`/staff/${person.id}/setup-link`, { method: "POST" });
    setBusy(false);
    if (!result.ok) return notify(failure(result), "bad");
    showLink(person.name, result.data);
  };

  return (
    <>
      <PageHead title="Staff">
        <button type="button" onClick={() => setAdding(true)} className={button("primary", "sm")}>
          <UserPlus size={18} aria-hidden />
          Add someone
        </button>
      </PageHead>
      <div className="space-y-6">
        <ul className="divide-y divide-border rounded-md border border-border bg-surface">
          {data.staff.map((s) => {
            const own = s.id === me.id;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-48 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={`font-bold ${s.active ? "" : "text-muted"}`}>{s.name}</span>
                    {own && <Badge>You</Badge>}
                    {!s.active && <Badge tone="bad">No access</Badge>}
                    {s.active && s.pending && <Badge tone="gold">No password yet</Badge>}
                  </p>
                  <p className="text-sm break-all text-muted">{s.email}</p>
                </div>
                {own ? (
                  <span className="text-muted">{roleName(s.role)}</span>
                ) : (
                  <>
                    <Select
                      label={`Role for ${s.name}`}
                      value={s.role}
                      disabled={busy}
                      onChange={(e) => {
                        const role = e.target.value as RoleKey;
                        if (window.confirm(`Make ${s.name} ${roleName(role)}? It applies straight away.`))
                          void change(s, { role }, `${s.name} is now ${roleName(role)}.`);
                      }}
                    >
                      {data.roles.map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.name}
                        </option>
                      ))}
                    </Select>
                    {s.active && (
                      <button type="button" disabled={busy} onClick={() => void newLink(s)} className={button("outline", "sm")}>
                        {s.pending ? "New setup link" : "Reset password"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (s.active && !window.confirm(`Remove access for ${s.name}? They are signed out at once.`)) return;
                        void change(s, { active: !s.active }, `${s.name} ${s.active ? "no longer has access" : "has access again"}.`);
                      }}
                      className={button(s.active ? "dangerOutline" : "outline", "sm")}
                    >
                      {s.active ? "Deactivate" : "Activate"}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <Panel title="What each role can do">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-3xl text-sm">
              <thead className="border-b border-border">
                <tr>
                  <th scope="col" className="pb-3 text-left font-semibold text-muted">Action</th>
                  {data.roles.map((r) => (
                    <th key={r.key} scope="col" className="w-28 pb-3 text-center font-semibold">{r.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.permissions.map((p) => (
                  <tr key={p.key}>
                    <th scope="row" className="py-2.5 text-left font-medium">{p.description}</th>
                    {data.roles.map((r) => (
                      <td key={r.key} className="py-2.5 text-center">
                        {r.permissions.includes(p.key) ? (
                          <Check size={18} className="mx-auto text-success" aria-label="Yes" />
                        ) : (
                          <span className="sr-only">No</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {adding && (
        <AddStaff
          roles={data.roles}
          onClose={() => setAdding(false)}
          onAdded={(name, result) => {
            setAdding(false);
            reload();
            showLink(name, result);
          }}
        />
      )}
      {link && (
        <Sheet title={`Link for ${link.name}`} side="bottom" width="32rem" onClose={() => setLink(null)}>
          <div className="space-y-4 overflow-y-auto p-5">
            <p>
              Send this to {link.name} privately. It lets them choose their own password, works once and expires in{" "}
              {link.hours} hours.
            </p>
            <p data-setup-link className="rounded-sm border border-control bg-background p-3 text-sm break-all select-all">{link.url}</p>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(link.url).then(
                  () => notify("Link copied."),
                  () => notify("Copying is blocked. Select the link instead.", "bad"),
                )
              }
              className={button("primary", "md", "w-full")}
            >
              <Copy size={18} aria-hidden />
              Copy link
            </button>
            <p className="text-sm text-muted">It isn&apos;t shown again. If it gets lost, make a new one from the list.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}

function AddStaff({
  roles,
  onClose,
  onAdded,
}: {
  roles: StaffList["roles"];
  onClose: () => void;
  onAdded: (name: string, link: SetupLink) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<RoleKey | "">("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (role === "") return setErrors({ role: "Choose a role." });
    setBusy(true);
    const result = await adminApi<SetupLink>("/staff", { body: { name, email, role } });
    setBusy(false);
    if (result.ok) return onAdded(name.trim(), result.data);
    const fields = fieldErrors(result);
    setErrors(Object.keys(fields).length > 0 ? fields : { email: result.message });
  };

  return (
    <Sheet title="Add someone" side="bottom" width="30rem" onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-5 overflow-y-auto p-5">
        <TextField id="staff-name" label="Full name" autoComplete="off" value={name} error={errors.name && `The name ${errors.name}.`} onChange={(e) => setName(e.target.value)} />
        <TextField id="staff-email" label="Email" type="email" autoComplete="off" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
        <div>
          <label htmlFor="staff-role" className="font-semibold">Role</label>
          <Select id="staff-role" label="Role" value={role} onChange={(e) => setRole(e.target.value as RoleKey)} className="mt-2 w-full">
            <option value="" disabled>Choose a role</option>
            {roles.map((r) => (
              <option key={r.key} value={r.key}>{r.name}</option>
            ))}
          </Select>
          {errors.role && <p className="mt-1.5 text-sm text-danger">{errors.role}</p>}
        </div>
        <button type="submit" disabled={busy} className={button("primary", "md", "w-full")}>
          {busy ? "Adding…" : "Add and get their link"}
        </button>
      </form>
    </Sheet>
  );
}
