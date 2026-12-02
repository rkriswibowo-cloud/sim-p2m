"use client";

import { Eye, Link2, Pencil, Plus, RotateCcw, Save, ShieldCheck, Trash2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { confirmRemoval, workspaceToastOptions } from "../confirm-removal";

type Institution = { id: number; name: string; code: string; active: boolean; canRead: boolean; canAudit: boolean };
type Account = { id: number; name: string; email: string; active: boolean; membership: boolean; roles: number[]; superadmin: boolean; permissions: string[] | null };
type Role = { id: number; name: string; active: boolean; permissions: string[] };
type Workspace = { users: Account[]; roles: Role[]; permissions: string[]; canCreateUser: boolean };
type Audit = { id: number; actor: number; action: string; mode: string; role: string; subject: string; when: string };
type Mode = "production" | "trial-admin" | "trial-reader";

const menuPermissions: Record<string, string> = {
  "iam.read": "Lihat Manajemen User",
  "iam.manage": "Tambah pengguna",
  "masterdata.read": "Lihat Master Data",
  "masterdata.manage": "Kelola Master Data",
  "audit.read": "Lihat Audit",
  "grants.read": "Lihat Hibah",
  "grants.manage": "Kelola Hibah",
  "research.apply": "Buat dan kirim Usulan Penelitian",
  "research.verify": "Verifikasi syarat & seleksi administrasi",
  "research.review": "Nilai usulan sebagai Reviewer",
  "research.decide": "Rekomendasi pendanaan dan kelola kontrak",
  "funding.approve": "Persetujuan Final Pendanaan",
  "community.draft": "Kelola draf usulan Pengabdian kepada Masyarakat",
  "documents.read": "Lihat dan unduh template dokumen",
  "reports.draft": "Kelola draf laporan penelitian",
};
const accountMenus = [
  { name: "Manajemen User", read: "iam.read", manage: "iam.manage", action: "Tambah pengguna" },
  { name: "Master Data", read: "masterdata.read", manage: "masterdata.manage", action: "Tambah, ubah, hapus" },
  { name: "Audit", read: "audit.read" },
  { name: "Hibah", read: "grants.read", manage: "grants.manage", action: "Kelola periode dan skema" },
  { name: "Penelitian", read: "research.apply", manage: "research.verify", action: "Verifikasi & seleksi" },
  { name: "Review Substansi", read: "research.review" },
  { name: "Rekomendasi Pendanaan", read: "research.decide" },
  { name: "Persetujuan Final Pendanaan", read: "funding.approve" },
  { name: "Pengabdian kepada Masyarakat", read: "community.draft" },
  { name: "Dokumen", read: "documents.read" },
  { name: "Laporan", read: "reports.draft" },
] as const;
type AccessDraft = { roles: number[]; permissions: string[] | null };
const emptyAccess: AccessDraft = { roles: [], permissions: null };

function effectivePermissions(draft: AccessDraft, roles: Role[]) {
  return new Set(draft.permissions ?? roles.filter(role => role.active && draft.roles.includes(role.id)).flatMap(role => role.permissions));
}

function permissionPayload(draft: AccessDraft) {
  return draft.permissions === null ? { roles: draft.roles, followRoles: true } : { roles: draft.roles, permissions: draft.permissions };
}

function togglePermission(draft: AccessDraft, roles: Role[], code: string, checked: boolean) {
  const permissions = effectivePermissions(draft, roles);
  if (checked) permissions.add(code); else permissions.delete(code);
  for (const menu of accountMenus) {
    if ("manage" in menu && permissions.has(menu.manage)) permissions.add(menu.read);
  }
  return { ...draft, permissions: Array.from(permissions) };
}

function RoleChoices({ roles, value, onChange, disabled }: {
  roles: Role[]; value: number[]; onChange: (value: number[]) => void; disabled: boolean;
}) {
  const choices = roles.filter(role => role.active || value.includes(role.id));
  if (!choices.length) return <p className="text-xs text-muted-foreground">Belum ada role.</p>;
  return <ul className="space-y-1.5">
    {choices.map(role => <li key={role.id}>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={value.includes(role.id)} disabled={disabled || (!role.active && !value.includes(role.id))}
          onChange={event => onChange(event.target.checked ? [...value, role.id] : value.filter(id => id !== role.id))} className="mt-0.5 shrink-0" />
        <span className="break-words">{role.name}{role.active ? "" : " (nonaktif)"}</span>
      </label>
    </li>)}
  </ul>;
}

function MenuChecks({ menu, permissions, disabled, onChange }: {
  menu: typeof accountMenus[number]; permissions: Set<string>; disabled: boolean;
  onChange: (code: string, checked: boolean) => void;
}) {
  const canManage = "manage" in menu && permissions.has(menu.manage);
  const accessLabel = menu.read.endsWith(".draft") ? "Kelola draf" : menu.read === "documents.read" ? "Unduh template" : "Lihat";
  return <div className="space-y-1.5 text-xs">
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={permissions.has(menu.read)} disabled={disabled || canManage}
        onChange={event => onChange(menu.read, event.target.checked)} aria-label={`${accessLabel} ${menu.name}`} />
      {accessLabel}
    </label>
    {"manage" in menu && <label className="flex items-center gap-2">
      <input type="checkbox" checked={canManage} disabled={disabled}
        onChange={event => onChange(menu.manage, event.target.checked)} aria-label={`${menu.action} di ${menu.name}`} />
      {menu.action}
    </label>}
  </div>;
}

function EffectivePermissionList({ permissions }: { permissions: Set<string> }) {
  return <div className="rounded-md border border-border p-3 text-sm">
    <h4 className="font-semibold">Izin yang berlaku</h4>
    {permissions.size > 0 ? <ul className="mt-2 grid gap-1 sm:grid-cols-2">
      {[...permissions].map(code => <li key={code}>{menuPermissions[code] ?? code}</li>)}
    </ul> : <p className="mt-1 text-muted-foreground">Belum ada izin aktif.</p>}
  </div>;
}

function AccountAccessForm({ draft, roles, pending, changed, onChange, onSave }: {
  draft: AccessDraft; roles: Role[]; pending: boolean; changed: boolean;
  onChange: (value: AccessDraft) => void; onSave: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const permissions = effectivePermissions(draft, roles);
  return <form onSubmit={onSave} className="space-y-3">
    <div className="grid gap-3 md:grid-cols-2">
      <fieldset className="rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Role akun</legend>
        <RoleChoices roles={roles} value={draft.roles} disabled={pending} onChange={value => onChange({ ...draft, roles: value })} />
      </fieldset>
      <fieldset className="space-y-2 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Sumber izin</legend>
        <label className="flex items-start gap-2 text-sm"><input type="radio" name="permission-mode" checked={draft.permissions === null} disabled={pending}
          onChange={() => onChange({ ...draft, permissions: null })} /> <span>Ikuti role <span className="block text-xs text-muted-foreground">Izin dari semua role aktif digabung.</span></span></label>
        <label className="flex items-start gap-2 text-sm"><input type="radio" name="permission-mode" checked={draft.permissions !== null} disabled={pending}
          onChange={() => onChange({ ...draft, permissions: [...permissions] })} /> <span>Izin khusus akun <span className="block text-xs text-muted-foreground">Daftar izin ini menggantikan izin dari role.</span></span></label>
      </fieldset>
    </div>
    {draft.permissions !== null ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {accountMenus.map(menu => <fieldset key={menu.read} className="rounded-md border border-border p-2">
        <legend className="px-1 text-xs font-semibold">{menu.name}</legend>
        <MenuChecks menu={menu} permissions={permissions} disabled={pending} onChange={(code, checked) => onChange(togglePermission(draft, roles, code, checked))} />
      </fieldset>)}
    </div> : <EffectivePermissionList permissions={permissions} />}
    <Button type="submit" disabled={pending || !changed}><Save size={15} aria-hidden="true" /> Simpan akses</Button>
  </form>;
}

async function request<T>(path: string, payload?: unknown, method = "POST"): Promise<T> {
  const response = await fetch(path, payload === undefined ? {} : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (response.status === 401) {
    window.location.replace("/login?renew=1");
    throw new Error("Sesi berakhir.");
  }
  if (response.status === 403) throw new Error("Akun atau peran ini tidak memiliki izin.");
  if (response.status === 409) throw new Error("Perubahan diblokir karena akun Superadmin harus tetap aktif.");
  if (response.status === 404) throw new Error("Data atau lingkungan yang dipilih belum tersedia.");
  if (response.status === 400) throw new Error("Periksa isian formulir.");
  if (!response.ok) throw new Error("Layanan belum dapat menyimpan atau memuat data.");
  return response.json();
}

export function AccessPanel({ section }: { section: "access" | "institutions" | "audit" }) {
  const [mode, setMode] = useState<Mode>("production");
  const base = mode === "production" ? "/api/v1/iam" : `/api/v1/trial/${mode}/iam`;
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [id, setID] = useState(0);
  const [system, setSystem] = useState(false);
  const [canTrial, setCanTrial] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace>();
  const [audit, setAudit] = useState<Audit[]>();
  const auditRequest = useRef(0);
  const [error, setError] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [pending, setPending] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, AccessDraft>>({});
  const [newAccess, setNewAccess] = useState<AccessDraft>(emptyAccess);
  const [accessTab, setAccessTab] = useState<"users" | "roles">("users");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [profileTab, setProfileTab] = useState<"access" | "profile">("access");
  const accountEditor = useRef<HTMLDivElement>(null);
  const [profileID, setProfileID] = useState(0);
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const endpoint = `${base}/institutions/${id}`;
  const selected = institutions.find(item => item.id === id);
  const canRead = selected?.canRead ?? false;

  useEffect(() => {
    let active = true;
    void request<{ items: Institution[]; system: boolean }>(base + "/institutions").then(data => {
      if (!active) return;
      const allowed = data.items.filter(item => (showInactive || item.active) && (section === "institutions" || (section === "audit" ? item.canAudit : item.canRead)));
      setInstitutions(allowed);
      setSystem(data.system);
      if (mode === "production") setCanTrial(data.system);
      setID(previous => allowed.some(item => item.id === previous) ? previous : (allowed[0]?.id ?? 0));
      setReady(true);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [base, mode, revision, section, showInactive]);

  useEffect(() => {
    if (!id || !canRead || section !== "access") return;
    let active = true;
    void request<Workspace>(endpoint + "/workspace").then(data => {
      if (active) setWorkspace(data);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [endpoint, id, canRead, revision, section, showInactive]);

  const submit = useCallback(async (event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<unknown>, reset = false) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setPending(true);
    try {
      await action(data);
      if (reset) form.reset();
      setWorkspace(undefined);
      auditRequest.current++;
      setAudit(undefined);
      setRevision(previous => previous + 1);
      toast.success("Perubahan disimpan.", workspaceToastOptions);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Perubahan gagal disimpan.";
      setError(message);
      toast.error(message, workspaceToastOptions);
    } finally { setPending(false); }
  }, []);

  function clearEditors() {
    setDrafts({});
    setNewAccess(emptyAccess);
    setProfileID(0);
    setRoleFilter("");
    setSearch("");
  }

  async function removeEntry(path: string, title: string, detail: string) {
    setPending(true);
    try {
      if (!await confirmRemoval(title, detail)) return;
      await request(path, null, "DELETE");
      setError("");
      setWorkspace(undefined);
      auditRequest.current++;
      setAudit(undefined);
      setRevision(previous => previous + 1);
      toast.success("Data dihapus dari daftar aktif.", workspaceToastOptions);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Data gagal dihapus.";
      setError(message);
      toast.error(message, workspaceToastOptions);
    } finally {
      setPending(false);
    }
  }

  async function switchMode(value: Mode) {
    if (value === mode) return;
    if (value !== "production") {
      setPending(true);
      try {
        await request(`/api/v1/trial/${value}/iam/enter`, {});
      } catch (err) {
        setError(err instanceof Error ? err.message : "Trial belum tersedia.");
        return;
      } finally {
        setPending(false);
      }
    }
    auditRequest.current++;
    setMode(value); setID(0); setInstitutions([]); setSystem(false); setWorkspace(undefined);
    setAudit(undefined); setError(""); setReady(false);
    clearEditors();
  }

  async function loadAudit(before?: number) {
    const requestID = ++auditRequest.current;
    setError("");
    try {
      const rows = await request<Audit[]>(endpoint + "/audit" + (before ? `?before=${before}` : ""));
      if (requestID === auditRequest.current) setAudit(previous => before && previous ? [...previous, ...rows] : rows);
    } catch (err) {
      if (requestID === auditRequest.current) setError(err instanceof Error ? err.message : "Audit gagal dimuat.");
    }
  }

  const visibleUsers = workspace?.users.filter(item => showInactive || (item.active && item.membership)) ?? [];
  const profile = workspace?.users.find(item => item.id === profileID);
  const filteredUsers = visibleUsers.filter(item => (!roleFilter || item.roles.includes(Number(roleFilter))) &&
    `${item.name} ${item.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const profileAccess = profile ? drafts[profile.id] ?? { roles: profile.roles, permissions: profile.permissions } : emptyAccess;

  function openAccount(account: Account) {
    setProfileID(account.id);
    setProfileTab(system && account.superadmin ? "profile" : "access");
    setError("");
    requestAnimationFrame(() => accountEditor.current?.scrollIntoView({ block: "start" }));
  }

  return (
    <>
      <header className="workspace-heading">
        <h1 className="text-2xl font-semibold tracking-tight">{section === "institutions" ? "Institusi" : section === "audit" ? "Audit" : "Pengguna & Role"}</h1>
        {mode !== "production" && <p className="mt-1 text-sm font-medium text-brand">Mode trial · database terpisah</p>}
      </header>
      <div className="workspace-toolbar grid gap-2 sm:grid-cols-[minmax(0,13rem)_minmax(0,24rem)]">
        {canTrial && <div className="min-w-0"><label htmlFor="access-mode" className="mb-1 block">Lingkungan dan peran</label>
          <select id="access-mode" value={mode} onChange={event => void switchMode(event.target.value as Mode)} disabled={pending} className="w-full">
            <option value="production">Operasional</option>
            <option value="trial-admin">Trial · Pengelola</option>
            <option value="trial-reader">Trial · Pembaca</option>
          </select>
        </div>}
        <div className="min-w-0"><label htmlFor="access-institution" className="mb-1 block">Institusi</label>
          <select id="access-institution" value={id} onChange={event => { auditRequest.current++; clearEditors(); setID(Number(event.target.value)); setWorkspace(undefined); setAudit(undefined); setError(""); }} disabled={pending || !institutions.length} className="w-full">
            {!institutions.length && <option value={0}>Belum ada institusi</option>}
            {institutions.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code}){item.active ? "" : " · Nonaktif"}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={showInactive} disabled={pending} onChange={event => {
            auditRequest.current++;
            setWorkspace(undefined);
            setAudit(undefined);
            setShowInactive(event.target.checked);
          }} />
          Sertakan data nonaktif
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {section === "institutions" && ready && system && (
        <Card className="workspace-panel rounded-md">
          <CardHeader><CardTitle>Tambah institusi</CardTitle></CardHeader>
          <CardContent>
            <form method="post" onSubmit={event => void submit(event, data => request(base + "/institutions", { code: data.get("code"), name: data.get("name") }), true)} className="workspace-fields grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <Input label="Kode institusi baru" name="code" required maxLength={32} />
              <Input label="Nama institusi baru" name="name" required maxLength={200} />
              <Button data-action-tone="positive" disabled={pending}><Plus size={15} aria-hidden="true" /> Tambah institusi</Button>
            </form>
            {id > 0 && <form key={id} method="post" onSubmit={event => void submit(event, data => request(endpoint, { name: data.get("name"), active: data.has("active") }, "PUT"))} className="workspace-fields mt-3 flex flex-wrap items-end gap-2.5 border-t border-border pt-3">
              <Input label="Nama institusi terpilih" name="name" required maxLength={200} defaultValue={institutions.find(item => item.id === id)?.name} />
              <label className="inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 text-sm font-medium">
                <input type="checkbox" name="active" defaultChecked={selected?.active} className="h-4 w-4 shrink-0 cursor-pointer" />
                <span>Institusi aktif</span>
              </label>
              <Button data-action-tone="positive" variant="outline" disabled={pending}><Save size={15} aria-hidden="true" /> Simpan institusi</Button>
              {selected?.active && <Button data-action-tone="danger" type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => void removeEntry(endpoint, `Hapus institusi ${selected.name}?`, "Institusi akan dinonaktifkan. Keanggotaan dan riwayatnya tetap tersimpan.")}>
                <Trash2 size={15} aria-hidden="true" /> Hapus institusi
              </Button>}
            </form>}
          </CardContent>
        </Card>
      )}
      {section === "audit" && selected?.canAudit && <Card className="workspace-panel rounded-md">
        <CardHeader><CardTitle>Audit</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <Button data-action-tone="info" variant="outline" onClick={() => void loadAudit()}><Eye size={15} aria-hidden="true" /> Lihat audit</Button>
          {audit?.length === 0 && <p className="text-sm">Belum ada peristiwa audit.</p>}
          {audit?.map(row => <p key={row.id} className="text-sm">{row.when} UTC · {row.action} · {row.role || "Tanpa sesi"} · {row.subject}</p>)}
          {!!audit?.length && audit.length % 50 === 0 && <Button data-action-tone="info" variant="outline" onClick={() => void loadAudit(audit.at(-1)?.id)}><Eye size={15} aria-hidden="true" /> Muat audit sebelumnya</Button>}
        </CardContent>
      </Card>}
      {section === "access" && workspace && (
        <>
          <nav aria-label="Bagian Pengguna dan Role" className="flex gap-2">
            <Button type="button" variant={accessTab === "users" ? "default" : "outline"} aria-pressed={accessTab === "users"} onClick={() => setAccessTab("users")}>Pengguna</Button>
            <Button type="button" variant={accessTab === "roles" ? "default" : "outline"} aria-pressed={accessTab === "roles"} onClick={() => setAccessTab("roles")}>Role & Izin</Button>
          </nav>
          {accessTab === "users" && <Card className="workspace-panel rounded-md">
            <CardHeader><CardTitle>Pengguna institusi</CardTitle></CardHeader>
            <CardContent className="workspace-fields space-y-3">
              {workspace.canCreateUser && <details className="rounded-md border border-border bg-background">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium"><UserPlus size={15} className="mr-1 inline shrink-0 align-text-bottom" aria-hidden="true" /> Tambah pengguna</summary>
                <form method="post" onSubmit={event => void submit(event, async data => {
                  await request(endpoint + "/users", {
                    ...Object.fromEntries(data),
                    ...(system ? permissionPayload(newAccess) : {}),
                  });
                  setNewAccess(emptyAccess);
                }, true)} className="grid gap-3 px-3 pb-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input label="Nama pengguna baru" name="name" required maxLength={160} />
                    <Input label="Email pengguna baru" name="email" type="email" required maxLength={254} />
                    <Input label="Kata sandi awal" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
                  </div>
                  {system && <>
                    <fieldset className="rounded-md border border-border p-2">
                      <legend className="px-1 text-xs font-semibold">Paket izin pengguna baru (role)</legend>
                      <RoleChoices roles={workspace.roles} value={newAccess.roles} disabled={pending}
                        onChange={roles => setNewAccess({ ...newAccess, roles })} />
                    </fieldset>
                    <details className="rounded-md border border-border p-3">
                      <summary className="cursor-pointer text-sm font-medium">Izin khusus akun</summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      {accountMenus.map(menu => <fieldset key={menu.read} className="min-w-0 rounded-md border border-border p-2">
                        <legend className="px-1 text-xs font-semibold">{menu.name}</legend>
                        <MenuChecks menu={menu} permissions={effectivePermissions(newAccess, workspace.roles)} disabled={pending}
                          onChange={(code, checked) => setNewAccess(togglePermission(newAccess, workspace.roles, code, checked))} />
                      </fieldset>)}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {newAccess.permissions === null ? "Centang menu mengikuti role yang dipilih." : "Centang menu disesuaikan untuk akun ini."}
                      {newAccess.permissions !== null && <button data-action-tone="attention" type="button" className="ml-2 text-brand underline"
                        onClick={() => setNewAccess({ ...newAccess, permissions: null })}><RotateCcw size={15} className="mr-1 inline shrink-0 align-text-bottom" aria-hidden="true" /> Ikuti role lagi</button>}
                    </p>
                    </details>
                  </>}
                  <Button data-action-tone="positive" disabled={pending} className="justify-self-start"><Save size={15} aria-hidden="true" /> Simpan pengguna</Button>
                </form>
              </details>}
              {system && <details className="rounded-md border border-border bg-background">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium"><Link2 size={15} className="mr-1 inline shrink-0 align-text-bottom" aria-hidden="true" /> Hubungkan akun yang sudah ada</summary>
                <form method="post" onSubmit={event => void submit(event, data => request(endpoint + "/memberships", { email: data.get("email") }), true)} className="flex flex-wrap items-end gap-3 px-3 pb-3">
                  <Input label="Email akun yang sudah ada" name="email" type="email" required />
                  <Button data-action-tone="positive" variant="outline" disabled={pending}><UserPlus size={15} aria-hidden="true" /> Tambahkan ke institusi</Button>
                </form>
              </details>}
              <div className="flex flex-wrap items-end gap-3">
                <Input label="Cari nama atau email" value={search} onChange={event => setSearch(event.target.value)} />
                <label className="grid gap-1 text-sm">Role
                  <select value={roleFilter} onChange={event => setRoleFilter(event.target.value)} className="rounded-md border border-input bg-background p-2">
                    <option value="">Semua role</option>
                    {workspace.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
                  </select>
                </label>
                <p className="pb-2 text-sm text-muted-foreground">{filteredUsers.length} pengguna</p>
              </div>
              <div ref={accountEditor} className="scroll-mt-6" />
              {profile && <Card className="rounded-md">
                <CardHeader className="flex flex-wrap items-start justify-between gap-2 sm:flex-row">
                  <div><CardTitle>{profile.name}</CardTitle><p className="text-sm text-muted-foreground">{profile.email}</p></div>
                  <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setProfileID(0)}>Tutup</Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {system && <div role="group" aria-label="Pengaturan akun" className="flex gap-2">
                    {!profile.superadmin && <Button type="button" size="sm" variant={profileTab === "access" ? "default" : "outline"} aria-pressed={profileTab === "access"} onClick={() => setProfileTab("access")}>Role & Izin</Button>}
                    <Button type="button" size="sm" variant={profileTab === "profile" ? "default" : "outline"} aria-pressed={profileTab === "profile"} onClick={() => setProfileTab("profile")}>Profil & Keamanan</Button>
                  </div>}
                  {!system && <EffectivePermissionList permissions={profile.superadmin ? new Set(workspace.permissions) : effectivePermissions(profileAccess, workspace.roles)} />}
                  {system && profileTab === "access" && !profile.superadmin && <AccountAccessForm key={profile.id}
                    draft={profileAccess} roles={workspace.roles} pending={pending} changed={!!drafts[profile.id]}
                    onChange={value => setDrafts(previous => ({ ...previous, [profile.id]: value }))}
                    onSave={event => void submit(event, async () => {
                      await request(`${endpoint}/users/${profile.id}`, { active: profile.membership, ...permissionPayload(profileAccess) }, "PUT");
                      setDrafts(previous => { const next = { ...previous }; delete next[profile.id]; return next; });
                    })} />}
                </CardContent>
              </Card>}
              {system && profile && profileTab === "profile" && <Card className="rounded-md">
                <CardHeader><CardTitle>Profil & Keamanan</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <form key={profile.id} method="post" className="flex flex-wrap items-end gap-2" onSubmit={event =>
                    void submit(event, data => request(`${base}/users/${profile.id}/profile`, Object.fromEntries(data), "PUT"))}>
                    <Input id="profile-name" label="Nama akun" name="name" defaultValue={profile.name} required maxLength={160} />
                    <Input id="profile-email" label="Email akun" name="email" type="email" defaultValue={profile.email} required maxLength={254} />
                    <Button data-action-tone="positive" variant="outline" disabled={pending}><Save size={15} aria-hidden="true" /> Simpan profil</Button>
                  </form>
                  {mode === "production" && profile.active && <details key={profile.id} className="rounded-md border border-border p-3">
                    <summary className="cursor-pointer text-sm font-semibold">Reset kata sandi</summary>
                    <p className="mt-2 text-sm text-muted-foreground">Semua sesi aktif akun {profile.email} akan berakhir setelah reset.</p>
                    <form method="post" className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event =>
                      void submit(event, async data => {
                        const password = String(data.get("password") ?? "");
                        if (password !== data.get("confirmation")) throw new Error("Konfirmasi kata sandi tidak cocok.");
                        await request(`${base}/users/${profile.id}/password`, { password }, "PUT");
                      }, true)}>
                      <Input label="Kata sandi baru" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
                      <Input label="Ulangi kata sandi baru" name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={256} />
                      <Button data-action-tone="edit" type="submit" variant="outline" disabled={pending}>Reset kata sandi</Button>
                    </form>
                  </details>}
                  <div className="flex flex-wrap gap-2 border-t border-border pt-2">
                    {profile.active ? <Button data-action-tone="danger" type="button" variant="outline" size="sm" className="text-destructive" disabled={pending}
                      onClick={() => void removeEntry(`${base}/users/${profile.id}`, `Hapus akun ${profile.name}?`, "Akun akan dinonaktifkan dan sesi aktif dicabut.")}><Trash2 size={15} aria-hidden="true" /> Hapus akun</Button>
                      : <form method="post" onSubmit={event => void submit(event, () => request(`${base}/users/${profile.id}/active`, { active: true }, "PUT"))}><Button data-action-tone="positive" size="sm" variant="outline" disabled={pending}><UserCheck size={15} aria-hidden="true" /> Aktifkan akun</Button></form>}
                    {profile.membership ? <Button data-action-tone="danger" type="button" variant="outline" size="sm" className="text-destructive" disabled={pending}
                      onClick={() => void removeEntry(`${endpoint}/users/${profile.id}`, `Hapus keanggotaan ${profile.name}?`, "Akses pengguna ke institusi ini akan dinonaktifkan.")}><Trash2 size={15} aria-hidden="true" /> Hapus keanggotaan</Button>
                      : <form method="post" onSubmit={event => void submit(event, () => request(`${endpoint}/users/${profile.id}`, { active: true, ...permissionPayload({ roles: profile.roles, permissions: profile.permissions }) }, "PUT"))}><Button data-action-tone="positive" size="sm" variant="outline" disabled={pending}><UserCheck size={15} aria-hidden="true" /> Aktifkan keanggotaan</Button></form>}
                    <form method="post" onSubmit={event => void submit(event, () => request(`${base}/users/${profile.id}/superadmin`, { granted: !profile.superadmin }, "PUT"))}>
                      <Button data-action-tone="edit" variant="outline" size="sm" disabled={pending}><ShieldCheck size={15} aria-hidden="true" /> {profile.superadmin ? "Cabut akses Superadmin" : "Jadikan Superadmin"}</Button>
                    </form>
                  </div>
                </CardContent>
              </Card>}
              {!filteredUsers.length ? <p className="text-sm text-muted-foreground">Tidak ada pengguna yang cocok.</p> :
                <div className="overflow-x-auto">
                  <table className="workspace-table data-table w-full min-w-[36rem] text-left text-sm">
                    <thead><tr><th scope="col">Akun</th><th scope="col">Role</th><th scope="col">Sumber izin</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
                    <tbody>{filteredUsers.map(item => <tr key={item.id}>
                      <th scope="row" className="font-medium">{item.name}<span className="block break-all text-xs font-normal text-muted-foreground">{item.email}</span></th>
                      <td>{item.superadmin ? "Superadmin" : workspace.roles.filter(role => item.roles.includes(role.id)).map(role => role.active ? role.name : `${role.name} (nonaktif)`).join(", ") || "—"}</td>
                      <td>{item.superadmin ? "Akses penuh" : item.permissions === null ? "Ikuti role" : "Izin khusus"}</td>
                      <td>{!item.active ? "Akun nonaktif" : !item.membership ? "Keanggotaan nonaktif" : "Aktif"}</td>
                      <td><Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => openAccount(item)} aria-label={`${system ? "Kelola" : "Lihat izin"} ${item.name}`}>
                        {system ? <Pencil size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />} {system ? "Kelola" : "Lihat izin"}
                      </Button></td>
                    </tr>)}</tbody>
                  </table>
                </div>}
            </CardContent>
          </Card>}
          {accessTab === "roles" && <Card className="workspace-panel rounded-md">
            <CardHeader><CardTitle>Role institusi</CardTitle></CardHeader>
            <CardContent className="workspace-fields space-y-3">
              {system && [undefined, ...workspace.roles.filter(role => showInactive || role.active)].map(role => (
                <details key={role?.id ?? "new"} className="rounded-md border border-border p-3">
                  <summary className="cursor-pointer text-sm font-semibold">{role ? `${role.name} · ${role.active ? "Aktif" : "Nonaktif"} · ${role.permissions.length} izin` : "Tambah role"}</summary>
                <form method="post" onSubmit={event => void submit(event, data => request(endpoint + "/roles" + (role ? `/${role.id}` : ""), { name: data.get("name"), active: data.has("active"), permissions: data.getAll("permission") }, role ? "PUT" : "POST"), !role)} className="mt-3 grid gap-3 text-sm">
                  <Input id={`role-${role?.id ?? "new"}`} label={role ? "Nama role" : "Nama role baru"} name="name" defaultValue={role?.name} required maxLength={64} />
                  <label className="inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 text-sm font-medium">
                    <input type="checkbox" name="active" defaultChecked={role?.active ?? true} className="h-4 w-4 shrink-0 cursor-pointer" />
                    <span>Aktif</span>
                  </label>
                  <fieldset className="grid gap-2 sm:grid-cols-2">
                    <legend className="mb-2 font-semibold">Izin role</legend>
                  {workspace.permissions.map(permission => <label key={permission} className="flex items-center gap-1.5"><input type="checkbox" name="permission" value={permission} defaultChecked={role?.permissions.includes(permission)} /> {menuPermissions[permission] ?? permission}</label>)}
                  </fieldset>
                  <div className="flex flex-wrap gap-2">
                  <Button data-action-tone="positive" disabled={pending}>{role ? <Save size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} {role ? "Simpan role" : "Tambah role"}</Button>
                  {role?.active && <Button data-action-tone="danger" type="button" variant="outline" className="text-destructive" disabled={pending} onClick={() => void removeEntry(`${endpoint}/roles/${role.id}`, `Hapus role ${role.name}?`, "Role dan izin yang diberikan lewat role ini akan dinonaktifkan. Riwayat penetapannya tetap tersimpan.")}>
                    <Trash2 size={15} aria-hidden="true" /> Hapus role
                  </Button>}
                  </div>
                </form>
                </details>
              ))}
              {!system && workspace.roles.filter(role => showInactive || role.active).map(role => <p key={role.id} className="text-sm">{role.name} · {role.permissions.map(permission => menuPermissions[permission] ?? permission).join(", ")}</p>)}
            </CardContent>
          </Card>}
        </>
      )}
    </>
  );
}
