"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, json } from "../penelitian/view";

type Account = { id: number; name: string; email: string; custom: boolean; canReview: boolean; needsPassword: boolean };
type Reviewer = { id: number; name: string; email: string; userId?: number; loginEmail?: string };
export const reviewerLoginLabels: Record<string, string> = {
  unlinked: "Belum tertaut",
  inactive: "Akun atau profil nonaktif",
  password_required: "Menunggu sandi awal",
  no_permission: "Tertaut tanpa izin review",
  ready: "Siap ditugaskan",
};

export function ReviewerAccountEditor({ endpoint, reviewer, onClose, onSaved }: {
  endpoint: string; reviewer: Reviewer; onClose: () => void; onSaved: () => void;
}) {
  const [accounts, setAccounts] = useState<Account[]>();
  const [mode, setMode] = useState<"link" | "create">("link");
  const [userId, setUserId] = useState(reviewer.userId ?? 0);
  const [search, setSearch] = useState("");
  const [email, setEmail] = useState(reviewer.email);
  const [password, setPassword] = useState("");
  const [grantRole, setGrantRole] = useState(true);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const selected = accounts?.find(account => account.id === userId);
  const matching = accounts?.filter(account => account.id === userId ||
    `${account.name} ${account.email}`.toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    const controller = new AbortController();
    void api<Account[]>(endpoint + "/reviewer-accounts", { signal: controller.signal }).then(items => {
      if (controller.signal.aborted) return;
      setAccounts(items);
      if (!reviewer.userId) {
        setUserId(items.find(item => item.email.toLowerCase() === reviewer.email.toLowerCase())?.id ?? 0);
      }
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint, reviewer.email, reviewer.userId]);

  function generatePassword() {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    setPassword(Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join(""));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setPending(true);
    try {
      const body = mode === "create"
        ? { create: true, email, password }
        : { userId, grantRole: !!selected && !selected.custom && !selected.canReview && grantRole };
      await api(`${endpoint}/reviewers/${reviewer.id}/account`, json("PUT", body));
      setSaved(true);
      onSaved();
    } catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }

  return <Card>
    <CardHeader><CardTitle>Akun Login Reviewer · {reviewer.name}</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
      {saved ? <div className="space-y-3">
        <p role="status" className="text-sm">{mode === "create" ? "Akun Reviewer berhasil dibuat." : userId ? "Akun berhasil ditautkan." : "Tautan akun dilepas."}</p>
        {mode === "create" && <>
          <Input label="Email login" value={email.trim()} readOnly />
          <Input label="Sandi awal" value={password} readOnly />
          <p className="text-sm text-muted-foreground">Salin sandi sebelum menutup panel dan berikan kepada reviewer melalui kanal pribadi.</p>
        </>}
        <Button type="button" onClick={onClose}>Tutup</Button>
      </div> : <>
        {!reviewer.userId && <div className="flex gap-2">
          <Button type="button" variant={mode === "link" ? "default" : "outline"} aria-pressed={mode === "link"} disabled={pending} onClick={() => { setMode("link"); setError(""); }}>Tautkan Akun</Button>
          <Button type="button" variant={mode === "create" ? "default" : "outline"} aria-pressed={mode === "create"} disabled={pending} onClick={() => { setMode("create"); setError(""); }}>Buat Akun</Button>
        </div>}
        <form onSubmit={save} className="space-y-3">
          {mode === "link" ? <>
            <Input label="Cari nama atau email akun" value={search} disabled={pending} onChange={event => setSearch(event.target.value)} />
            <label className="grid gap-1 text-sm">Akun login
              <select value={userId} className="rounded border border-input bg-card p-2" disabled={pending || !accounts}
                onChange={event => setUserId(Number(event.target.value))}>
                <option value={0}>{reviewer.userId ? "Lepas tautan akun" : "Pilih akun aktif"}</option>
                {!!userId && !selected && <option value={userId}>{reviewer.loginEmail || "Akun tertaut"} (nonaktif)</option>}
                {matching?.map(account => <option key={account.id} value={account.id}>{account.name} · {account.email}</option>)}
              </select>
            </label>
            {selected && !selected.custom && !selected.canReview && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={grantRole} disabled={pending} onChange={event => setGrantRole(event.target.checked)} /> Tambahkan role Reviewer
            </label>}
            {selected?.custom && !selected.canReview && <p className="text-sm text-muted-foreground">Akun memakai izin khusus. Setelah menautkan, kelola izin review di Pengguna &amp; Role.</p>}
            {selected?.needsPassword && <p className="text-sm text-muted-foreground">Siapkan sandi awal akun ini melalui Akun Login Dosen.</p>}
          </> : <>
            <Input label="Email login" type="email" value={email} required maxLength={254} disabled={pending} onChange={event => setEmail(event.target.value)} />
            <div className="flex flex-wrap items-end gap-2">
              <Input label="Sandi awal" type="password" value={password} required minLength={12} maxLength={256} autoComplete="new-password"
                disabled={pending} onChange={event => setPassword(event.target.value)} />
              <Button type="button" variant="outline" disabled={pending} onClick={generatePassword}>Buat Sandi Acak</Button>
            </div>
            <p className="text-sm text-muted-foreground">Akun baru mendapat izin review melalui role Reviewer.</p>
          </>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || (mode === "link" && (!accounts || (!!userId && !selected) || (!userId && !reviewer.userId)))}>
              {pending ? "Menyimpan…" : mode === "create" ? "Buat Akun Reviewer" : "Simpan Tautan"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Batal</Button>
          </div>
        </form>
      </>}
    </CardContent>
  </Card>;
}
