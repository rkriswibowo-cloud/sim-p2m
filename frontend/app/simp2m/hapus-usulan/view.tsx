"use client";

import { RefreshCw, Search, ShieldAlert, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { confirmRemoval, workspaceToastOptions } from "../confirm-removal";

type ProgramFilter = "all" | "research" | "community";

type ProposalRow = {
  id: number;
  program: "research" | "community";
  title: string;
  ownerName: string;
  ownerEmail: string;
  periodName: string;
  schemeName: string;
  status: string;
  workflowStatus: string;
  fundingDecision: string;
  submittedAt: string;
  updatedAt: string;
};

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  if (response.status === 401) {
    window.location.replace("/login?renew=1");
    throw new Error("Sesi berakhir.");
  }
  if (response.status === 403) throw new Error("Hanya Superadmin yang dapat mengakses fitur ini.");
  if (response.status === 404) throw new Error("Data usulan tidak ditemukan atau sudah dihapus.");
  if (!response.ok) throw new Error("Layanan gagal memproses permintaan.");
  return response.json() as Promise<T>;
}

const programLabels: Record<"research" | "community", string> = {
  research: "Penelitian",
  community: "Pengabdian",
};

export function SuperadminProposalCleanupPanel({ institutions }: { institutions: { id: number; name: string }[] }) {
  const [institution, setInstitution] = useState(institutions[0].id);
  const [program, setProgram] = useState<ProgramFilter>("all");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ProposalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const endpoint = `/api/v1/iam/institutions/${institution}/superadmin/proposals`;

  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (program !== "all") params.set("program", program);
    if (query.trim()) params.set("q", query.trim());
    const suffix = params.toString() ? `?${params.toString()}` : "";
    void api<{ items: ProposalRow[] }>(`${endpoint}${suffix}`, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setItems(data.items ?? []);
        setError("");
        setLoading(false);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Gagal memuat data usulan.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [endpoint, program, query, revision]);

  async function removeOne(item: ProposalRow) {
    const ok = await confirmRemoval(
      `Hapus usulan ${programLabels[item.program]} ini?`,
      `Usulan "${item.title}" (${item.ownerName}) beserta seluruh data terkait (review, kontrak, laporan, logbook, luaran, dan lampiran) akan dihapus permanen meskipun sudah disetujui atau didanai.`
    );
    if (!ok) return;
    setPending(true);
    try {
      await api(`${endpoint}/${item.program}/${item.id}`, { method: "DELETE" });
      toast.success("Data usulan berhasil dihapus permanen.", workspaceToastOptions);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus usulan.", workspaceToastOptions);
    } finally {
      setPending(false);
    }
  }

  async function removeAll() {
    const scopeLabel = program === "all" ? "SEMUA usulan Penelitian & Pengabdian" : `SEMUA usulan ${programLabels[program]}`;
    const ok = await confirmRemoval(
      `Hapus ${scopeLabel}?`,
      `Tindakan ini akan menghapus permanen ${items.length} data ajuan yang tampil beserta seluruh kontrak, review, laporan, catatan harian, luaran, dan rekomendasinya di institusi terpilih, walaupun sudah disetujui atau didanai.`
    );
    if (!ok) return;
    setPending(true);
    try {
      const suffix = program === "all" ? "" : `?program=${program}`;
      await api(`${endpoint}${suffix}`, { method: "DELETE" });
      toast.success("Seluruh data ajuan pada cakupan terpilih berhasil dihapus permanen.", workspaceToastOptions);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus seluruh data ajuan.", workspaceToastOptions);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hapus Data Usulan (Khusus Superadmin)</h1>
          <p className="text-sm text-muted-foreground">
            Kelola dan hapus permanen data ajuan Penelitian maupun Pengabdian yang tersimpan, termasuk yang sudah disetujui atau didanai.
          </p>
        </div>
        <Button
          type="button"
          data-action-tone="danger"
          variant="destructive"
          disabled={pending || loading || items.length === 0}
          onClick={() => void removeAll()}
        >
          <Trash2 size={15} aria-hidden="true" />
          {program === "all" ? "Hapus Semua Data Ajuan" : `Hapus Semua (${programLabels[program]})`}
        </Button>
      </div>

      <Card className="workspace-panel rounded-md border-destructive/40">
        <CardContent className="flex items-start gap-3 p-3 text-sm">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
          <p className="text-muted-foreground">
            Menu ini khusus untuk <strong>Superadmin</strong>. Penghapusan bersifat permanen dan ikut menghapus riwayat review, persetujuan, kontrak, pencairan, catatan harian, laporan, dan lampiran terkait.
          </p>
        </CardContent>
      </Card>

      <Card className="workspace-panel rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Daftar Usulan Tersimpan ({items.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {institutions.length > 1 && (
              <select
                aria-label="Pilih institusi"
                value={institution}
                onChange={e => setInstitution(Number(e.target.value))}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            )}
            <div className="flex flex-wrap gap-1">
              {([["all", "Semua"], ["research", "Penelitian"], ["community", "Pengabdian"]] as const).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={program === key ? "default" : "outline"}
                  onClick={() => setProgram(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="relative min-w-[220px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-2.5 text-muted-foreground" aria-hidden="true" />
              <Input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Cari judul, pengusul, skema, periode, status..."
                className="h-9 pl-8 text-sm"
              />
            </div>
            <Button type="button" size="sm" variant="outline" disabled={loading || pending} onClick={reload}>
              <RefreshCw size={14} aria-hidden="true" /> Muat ulang
            </Button>
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {loading ? (
            <p className="text-sm text-muted-foreground">Memuat daftar usulan...</p>
          ) : items.length === 0 ? (
            <p className="rounded-md border border-border p-4 text-center text-sm text-muted-foreground">
              Tidak ada data usulan yang tersimpan pada filter ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Program</th>
                    <th className="px-3 py-2">Judul Usulan</th>
                    <th className="px-3 py-2">Pengusul</th>
                    <th className="px-3 py-2">Periode &amp; Skema</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map(item => (
                    <tr key={`${item.program}-${item.id}`} className="hover:bg-muted/20">
                      <td className="px-3 py-2 whitespace-nowrap font-medium">
                        {programLabels[item.program]} #{item.id}
                      </td>
                      <td className="px-3 py-2 max-w-xs">
                        <div className="font-medium break-words">{item.title || "(Tanpa judul)"}</div>
                        <div className="text-xs text-muted-foreground">
                          Diperbarui: {item.updatedAt}{item.submittedAt ? ` · Diajukan: ${item.submittedAt}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div>{item.ownerName}</div>
                        <div className="text-xs text-muted-foreground">{item.ownerEmail}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div>{item.schemeName || "-"}</div>
                        <div className="text-xs text-muted-foreground">{item.periodName || "-"}</div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs">
                        <div>Status: <strong>{item.status}</strong></div>
                        <div>Alur: {item.workflowStatus} · Dana: {item.fundingDecision}</div>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          data-action-tone="danger"
                          className="text-destructive"
                          disabled={pending}
                          onClick={() => void removeOne(item)}
                        >
                          <Trash2 size={14} aria-hidden="true" /> Hapus
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
