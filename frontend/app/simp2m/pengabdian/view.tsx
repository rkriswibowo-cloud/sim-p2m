"use client";

import { Eye, Pencil, Plus, Save, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { confirmRemoval, workspaceToastOptions } from "../confirm-removal";
import { ProposalFields } from "../penelitian/proposal-fields";
import { ScheduleFields } from "./schedule-fields";
import { CommunityPrintPreview } from "./print-preview";
import { budgetFormat, budgetGroups, costTotal, requestCommunity, totalCosts } from "./proposal-data";
import type { CommunityTemplate, Draft, DraftData, TeamOptions } from "./proposal-data";

type GrantOption = { id: number; scheme: string; period: string; year: number; budget: string; communityTemplate: CommunityTemplate };
type Institution = { id: number; name: string };

const blank: Draft = { id: 0, title: "", revision: 0, updatedAt: "", data: { partner: "", location: "", need: "", plan: "", outcome: "", budget: "" } };
const dates = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });

export function CommunityPanel({ institutions }: { institutions: Institution[] }) {
  const [tenant, setTenant] = useState(institutions[0]?.id ?? 0);
  const institution = institutions.find(item => item.id === tenant);
  return <section className="space-y-4">
    {institutions.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">
      Institusi <select value={tenant} onChange={event => setTenant(Number(event.target.value))}>
        {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {institution ? <Drafts key={tenant} institutionName={institution.name} endpoint={`/api/v1/iam/institutions/${tenant}/community`} /> : <p>Belum ada institusi aktif dengan izin PkM.</p>}
  </section>;
}

function Drafts({ endpoint, institutionName }: { endpoint: string; institutionName: string }) {
  const [items, setItems] = useState<Draft[]>();
  const [draft, setDraft] = useState<Draft>();
  const [preview, setPreview] = useState<Draft>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [teamOptions, setTeamOptions] = useState<TeamOptions>();
  const [teamFailed, setTeamFailed] = useState(false);
  const [grantOptions, setGrantOptions] = useState<GrantOption[]>();
  const [grantsFailed, setGrantsFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<Draft[]>(endpoint, controller.signal).then(setItems).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<GrantOption[]>(endpoint + "/grant-options", controller.signal)
      .then(result => { if (!controller.signal.aborted) setGrantOptions(result); })
      .catch(() => { if (!controller.signal.aborted) setGrantsFailed(true); });
    void requestCommunity<TeamOptions>(endpoint + "/team-options", controller.signal)
      .then(result => { if (!controller.signal.aborted) setTeamOptions(result); })
      .catch(() => { if (!controller.signal.aborted) setTeamFailed(true); });
    return () => controller.abort();
  }, [endpoint]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || pending) return;
    const current = draft.data.costs ? { ...draft, data: { ...draft.data, budget: totalCosts(draft.data.costs).toString() } } : draft;
    setPending(true);
    setError("");
    try {
      const result = await requestCommunity<{ id: number }>(current.id ? `${endpoint}/${current.id}` : endpoint, undefined, current.id ? "PUT" : "POST", current);
      const saved = { ...current, id: result.id, title: current.title.trim(), revision: current.revision + 1, updatedAt: new Date().toISOString() };
      setItems(previous => [saved, ...(previous ?? []).filter(item => item.id !== saved.id)]);
      setDraft(undefined);
      toast.success("Draf PkM disimpan.", workspaceToastOptions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function submit(item: Draft) {
    if (pending || !window.confirm(`Ajukan “${item.title}”? Usulan akan dikunci setelah dikirim.`)) return;
    setPending(true);
    setError("");
    try {
      await requestCommunity(`${endpoint}/${item.id}/submit`, undefined, "POST", { revision: item.revision, confirmed: true });
      setItems(previous => previous?.map(row => row.id === item.id
        ? { ...row, revision: row.revision + 1, submittedAt: row.submittedAt ?? new Date().toISOString(), selectionStatus: "submitted", selectionNote: "", fundingRequired: row.submittedAt ? row.fundingRequired : true } : row));
      toast.success("Usulan PkM berhasil diajukan.", workspaceToastOptions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function remove(item: Draft) {
    if (pending) return;
    setPending(true);
    try {
      if (!(await confirmRemoval("Hapus draf PkM?", item.title))) return;
      setError("");
      await requestCommunity(`${endpoint}/${item.id}`, undefined, "DELETE", { revision: item.revision });
      setItems(previous => previous?.filter(row => row.id !== item.id));
      if (draft?.id === item.id) setDraft(undefined);
      toast.success("Draf PkM dihapus.", workspaceToastOptions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  function update<K extends keyof DraftData>(key: K, value: DraftData[K]) {
    setDraft(previous => previous && { ...previous, data: { ...previous.data, [key]: value } });
  }

  function narrative(key: "need" | "plan" | "outcome" | "indicator" | "introduction" | "solution" | "technology" | "references",
    label: string, hint?: string, maxWords?: number) {
    const value = draft?.data[key] ?? "";
    const words = value.trim().split(/\s+/).filter(Boolean).length;
    return <label className="space-y-1 text-sm sm:col-span-2">
      <span>{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      <textarea rows={4} maxLength={key === "outcome" || key === "indicator" ? 3000 : 12000} value={value} onChange={event => update(key, event.target.value)}
        className="block w-full rounded-md border border-input bg-background p-2" />
      {maxWords !== undefined && <span className={words > maxWords ? "block text-xs text-destructive" : "block text-xs text-muted-foreground"}>{words} / {maxWords} kata</span>}
    </label>;
  }

  const schedule = draft?.data.schedule ?? [];
  const sister = draft?.communityTemplate === "sister_school";
  const costs = draft?.data.costs ?? [];
  const targets = draft?.data.targets ?? [];

  return <div className="space-y-4">
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Usulan Pengabdian</CardTitle>
        <Button data-action-tone="positive" type="button" size="sm" disabled={pending || !!draft || !items} onClick={() => setDraft(blank)}><Plus size={16} aria-hidden="true" /> Tambah draf</Button>
      </CardHeader>
      <CardContent>
        {!items && !error && <p role="status" className="text-sm text-muted-foreground">Memuat usulan…</p>}
        {items?.length === 0 && <p className="text-sm text-muted-foreground">Belum ada usulan PkM.</p>}
        {!!items?.length && <ul className="divide-y divide-border">
          {items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0"><p className="break-words font-medium">{item.title}</p>
              <p className="break-words text-xs text-muted-foreground">{item.data.partner && `${item.data.partner} · `}{dates.format(new Date(item.updatedAt))}</p>
              <p className="mt-1 text-xs font-medium">{item.submittedAt ? ({submitted: "Diajukan", admin_revision: "Revisi Administrasi", rejected_admin: "Ditolak Administrasi", admin_verified: "Lolos Administrasi", under_review: "Dalam Review", review_completed: "Review Selesai"} as Record<string, string>)[item.selectionStatus ?? ""] ?? "Diajukan" : "Draf"}</p>
              {item.submittedAt && item.selectionNote && <p className="text-xs whitespace-pre-wrap">{item.selectionNote}</p>}
              {item.fundingDecision && item.fundingDecision !== "pending" && <p className="text-sm">
                {item.fundingDecision === "funded" ? `Didanai · ${budgetFormat.format(BigInt(item.approvedBudget ?? "0"))}` : "Tidak Didanai"}{item.fundingNote && ` · ${item.fundingNote}`}
              </p>}
              {item.scheme && <p className="mt-1 text-xs text-brand">{item.scheme} · {item.period}</p>}
              {item.data.budget && <p className="mt-1 text-xs text-muted-foreground">Estimasi {budgetFormat.format(BigInt(item.data.budget))}</p>}
            </div>
            <div className="flex flex-wrap gap-1">
              <Button type="button" size="sm" variant="outline" disabled={pending || !!draft} onClick={() => setPreview(item)}>
                <Eye size={15} aria-hidden="true" /> Pratinjau / PDF
              </Button>
              {(!item.submittedAt || item.selectionStatus === "admin_revision") && <>
              <Button data-action-tone="positive" type="button" size="sm" disabled={pending || !!draft} onClick={() => void submit(item)}>
                <Send size={15} aria-hidden="true" /> {item.submittedAt ? "Kirim Ulang Revisi" : "Ajukan Usulan"}
              </Button>
              <Button data-action-tone="edit" type="button" size="sm" variant="ghost" onClick={() => setDraft(item)} disabled={pending || !!draft}><Pencil size={15} aria-hidden="true" /> Ubah</Button>
              {!item.submittedAt && <Button data-action-tone="danger" type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => void remove(item)} disabled={pending || !!draft}><Trash2 size={15} aria-hidden="true" /> Hapus</Button>}
              </>}
            </div>
          </li>)}
        </ul>}
      </CardContent>
    </Card>
    {draft && <Card>
      <CardHeader><CardTitle>{draft.id ? "Ubah draf" : "Draf baru"}</CardTitle></CardHeader>
      <CardContent><form onSubmit={save} data-community-editing="" className="space-y-3">
        <Input id="pkm-title" label="Judul kegiatan" required maxLength={300} disabled={pending} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
        <fieldset disabled={pending || !grantOptions || !!draft.submittedAt} className="min-w-0 space-y-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Skema Hibah Pengabdian</legend>
          <label className="block text-sm">Skema dan periode
            <select className="mt-1 block w-full" required={!!grantOptions?.length} value={draft.grantVersionId || ""} onChange={event => {
              const option = grantOptions?.find(item => item.id === Number(event.target.value));
              if (schedule.length && sister !== (option?.communityTemplate === "sister_school") &&
                  !window.confirm("Format jadwal berbeda antara skema. Ganti skema dan periksa kembali rentang setiap kegiatan?")) return;
              setDraft({ ...draft, grantVersionId: option?.id ?? 0, communityTemplate: option?.communityTemplate, scheme: option?.scheme ?? "", period: option?.period ?? "", grantBudget: option?.budget ?? "", proposalYear: option?.year });
            }}>
              <option value="">Pilih skema</option>
              {grantOptions?.map(option => <option key={option.id} value={option.id}>{option.scheme} · {option.period}{option.communityTemplate === "sister_school" && !/^sister[ -]?school$/i.test(option.scheme) ? " · Sister School" : ""} ({option.year})</option>)}
              {!!draft.grantVersionId && !grantOptions?.some(option => option.id === draft.grantVersionId) &&
                <option value={draft.grantVersionId}>{draft.scheme} · {draft.period} (pilihan tersimpan)</option>}
            </select>
          </label>
          {grantsFailed && <p role="alert" className="text-xs text-destructive">Daftar skema gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>}
          {grantOptions?.length === 0 && <p className="text-xs text-muted-foreground">Belum ada skema pada periode Pengabdian yang terbuka.</p>}
          {draft.grantBudget && <p className="text-sm text-muted-foreground">Pagu skema <strong className="text-foreground">{budgetFormat.format(BigInt(draft.grantBudget))}</strong></p>}
          {draft.grantBudget && (draft.data.costs ? totalCosts(costs) : BigInt(draft.data.budget || "0")) > BigInt(draft.grantBudget) &&
            <p className="text-sm text-destructive">Total RAB melampaui pagu skema.</p>}
        </fieldset>
        <fieldset disabled={pending} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Identitas Tim Pengusul</legend>
          {teamFailed && <p role="alert" className="text-sm text-destructive">Daftar tim gagal dimuat. Muat ulang halaman untuk memilih anggota.</p>}
          {!teamOptions && !teamFailed && <p role="status" className="text-sm text-muted-foreground">Memuat data ketua dan anggota…</p>}
          {teamOptions && <>
            <div className="rounded-md border border-border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Ketua pelaksana · akun pengusul</p>
              <p className="wrap-anywhere text-sm font-semibold">{teamOptions.chair.name}</p>
              {!teamOptions.chair.id && <p className="text-xs text-muted-foreground">Akun ini belum ditautkan ke dosen aktif di Master Data.</p>}
            </div>
            {!teamOptions.lecturers.some(item => item.id !== teamOptions.chair.id) && <p className="text-xs text-muted-foreground">Belum ada dosen aktif lain di Master Data untuk dipilih sebagai anggota.</p>}
            {!teamOptions.students.length && <p className="text-xs text-muted-foreground">Belum ada mahasiswa aktif di Master Data.</p>}
            <ProposalFields step={1} title="" field={null} budget="0" disabled={pending} onTitle={() => {}} onField={() => {}}
              communityTeam maxTeam={sister ? 2 : 3}
              teamHint={`Pilih maksimal ${sister ? 2 : 3} anggota dosen dari Master Data.`}
              data={{ team: draft.data.members ?? [], students: draft.data.students ?? [] }}
              options={{ fields: [], budgetCategories: [], lecturers: teamOptions.lecturers.filter(item => item.id !== teamOptions.chair.id).map(item => ({ ...item, name: item.code ? `${item.name} · ${item.code}` : item.name })), students: teamOptions.students }}
              onData={data => setDraft(previous => previous && { ...previous, data: { ...previous.data, members: data.team, students: data.students } })} />
          </>}
          {sister && <div className="grid gap-3 sm:grid-cols-2">
            <Input id="pkm-chair-expertise" label="Bidang keahlian ketua tim" maxLength={200}
              value={draft.data.chairExpertise ?? ""} onChange={event => update("chairExpertise", event.target.value)} />
            <Input id="pkm-chair-hours" label="Alokasi waktu ketua tim (jam/minggu)" type="number" min={1} max={168}
              value={draft.data.chairHours || ""} onChange={event => update("chairHours", Number(event.target.value))} />
          </div>}
          {draft.data.team && <details className="text-xs text-muted-foreground">
            <summary><Eye size={15} className="mr-1 inline shrink-0 align-text-bottom" aria-hidden="true" /> Catatan tim dari draf lama</summary>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{draft.data.team}</p>
          </details>}
        </fieldset>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Mitra dan Sasaran</legend>
          <Input id="pkm-partner" label={sister ? "Nama sekolah mitra" : "Nama mitra"} maxLength={200} value={draft.data.partner} onChange={event => update("partner", event.target.value)} />
          <Input id="pkm-location" label="Lokasi kegiatan" maxLength={300} value={draft.data.location} onChange={event => update("location", event.target.value)} />
          <Input id="pkm-audience" label="Kelompok sasaran" maxLength={300} value={draft.data.audience ?? ""} onChange={event => update("audience", event.target.value)} />
          {sister && <>
            <Input id="pkm-partner-representative" label="Nama penandatangan sekolah mitra" maxLength={200}
              value={draft.data.partnerRepresentative ?? ""} onChange={event => update("partnerRepresentative", event.target.value)} />
            <Input id="pkm-partner-identifier" label="NIP / NIK / NUPTK penandatangan sekolah mitra" maxLength={64}
              value={draft.data.partnerIdentifier ?? ""} onChange={event => update("partnerIdentifier", event.target.value)} />
            <a className="text-sm text-primary underline" href="/templates/sister-school/pernyataan-mitra.docx" download>Unduh surat pernyataan mitra</a>
          </>}
          <Input id="pkm-map" label="Tautan peta lokasi (opsional)" type="url" maxLength={2048} value={draft.data.locationMap ?? ""} onChange={event => update("locationMap", event.target.value)} />
        </fieldset>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">A–D. Rencana Usulan</legend>
          {narrative("introduction", "A. Pendahuluan", "Jelaskan kondisi mitra, tujuan kegiatan, dan kaitannya dengan MBKM atau IKU bila relevan.", 1000)}
          {narrative("need", "B. Permasalahan prioritas", "Uraikan masalah yang disepakati bersama mitra.", 500)}
          {narrative("solution", "B. Solusi yang ditawarkan", "Hubungkan solusi dengan masalah prioritas dan luaran yang ditargetkan.", 1500)}
          <div className="space-y-2 sm:col-span-2">
            <h3 className="text-sm font-medium">Target per solusi</h3>
            {targets.map((row, index) => <div className="grid items-end gap-2 rounded-md border border-border p-2 lg:grid-cols-[1fr_1fr_1fr_auto]" key={index}>
              {([["solution", "Solusi"], ["output", "Target luaran"], ["indicator", "Indikator capaian"]] as const).map(([key, label]) => <Input
                key={key} label={`${label} ${index + 1}`} required maxLength={300} value={row[key]}
                onChange={event => update("targets", targets.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} />)}
              <Button data-action-tone="danger" type="button" variant="ghost" className="text-destructive" aria-label={`Hapus target ${index + 1}`}
                onClick={() => update("targets", targets.filter((_, i) => i !== index))}><Trash2 size={16} aria-hidden="true" /></Button>
            </div>)}
            <Button data-action-tone="positive" type="button" size="sm" variant="outline" disabled={targets.length >= 30}
              onClick={() => update("targets", [...targets, { solution: "", output: "", indicator: "" }])}><Plus size={16} aria-hidden="true" /> Tambah target</Button>
          </div>
          {narrative("plan", "C. Metode pelaksanaan", "Jelaskan tahapan, partisipasi mitra, peran tim, evaluasi, dan keberlanjutan.", 1500)}
          {narrative("technology", "D. Gambaran IPTEKS", "Jelaskan bentuk, spesifikasi, kegunaan, dan manfaat IPTEKS bagi mitra.", 500)}
        </fieldset>
        <fieldset disabled={pending} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">E. Anggaran Biaya</legend>
          <p className="text-xs text-muted-foreground">Rinci kebutuhan dan justifikasi setiap pengeluaran. Honor pelaksana tidak diperbolehkan.</p>
          {draft.data.costs == null && draft.data.budget && <p className="text-sm text-muted-foreground">Estimasi draf sebelumnya: {budgetFormat.format(BigInt(draft.data.budget))}</p>}
          <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {budgetGroups.map(group => <div key={group.key} className="rounded border border-border p-2">
              <dt className="text-xs text-muted-foreground">{group.label} · {group.share}% di template</dt>
              <dd className="text-sm font-medium tabular-nums">{budgetFormat.format(totalCosts(costs.filter(row => row.category === group.key)))}</dd>
            </div>)}
          </dl>
          {costs.map((row, index) => <div key={index} className="grid min-w-0 items-end gap-2 rounded-md border border-border p-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1.2fr)]">
            <label className="block text-sm">Kelompok biaya {index + 1}
              <select className="mt-1 block w-full" value={row.category} required
                onChange={event => update("costs", costs.map((item, i) => i === index ? { ...item, category: event.target.value } : item))}>
                <option value="">Pilih kelompok</option>{budgetGroups.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
            </label>
            {([["item", "Kebutuhan", 300], ["reason", "Justifikasi anggaran", 500], ["price", "Harga satuan (Rp)", 15]] as const).map(([key, label, max]) => <Input key={key}
              label={label} required maxLength={max} inputMode={key === "price" ? "numeric" : undefined} pattern={key === "price" ? "[0-9]{1,15}" : undefined}
              value={row[key]} onChange={event => update("costs", costs.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} />)}
            <Input label="Jumlah" type="number" required min={1} max={100000} value={row.quantity || ""}
              onChange={event => update("costs", costs.map((item, i) => i === index ? { ...item, quantity: Number(event.target.value) } : item))} />
            <div className="flex min-w-0 items-end justify-between gap-1 text-sm"><span className="min-w-0"><span className="block text-xs text-muted-foreground">Subtotal</span><span className="wrap-anywhere tabular-nums">{budgetFormat.format(costTotal(row))}</span></span>
              <Button data-action-tone="danger" type="button" size="icon-sm" variant="ghost" className="shrink-0 text-destructive" aria-label={`Hapus baris RAB ${index + 1}`}
                onClick={() => update("costs", costs.filter((_, i) => i !== index))}><Trash2 size={16} aria-hidden="true" /></Button>
            </div>
          </div>)}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button data-action-tone="positive" type="button" size="sm" variant="outline" disabled={costs.length >= 40}
              onClick={() => update("costs", [...costs, { category: "", item: "", reason: "", quantity: 1, price: "" }])}><Plus size={16} aria-hidden="true" /> Tambah rincian RAB</Button>
            <strong className="text-sm tabular-nums">Total RAB {budgetFormat.format(totalCosts(costs))}</strong>
          </div>
        </fieldset>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">{sister ? "J. Jadwal Pelaksanaan" : "F. Jadwal Pelaksanaan"}</legend>
          <Input id="pkm-start" label="Rencana mulai" type="date" value={draft.data.startsOn ?? ""} onChange={event => update("startsOn", event.target.value)} />
          <Input id="pkm-end" label="Rencana selesai" type="date" min={draft.data.startsOn || undefined} value={draft.data.endsOn ?? ""} onChange={event => update("endsOn", event.target.value)} />
          <div className="sm:col-span-2">
            <ScheduleFields rows={schedule} weekly={sister} onChange={rows => update("schedule", rows)} />
          </div>
        </fieldset>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">{sister ? "Luaran yang Dijanjikan" : "G. Produk atau Luaran"}</legend>
          {narrative("outcome", "Target produk atau luaran", "Contohnya modul, produk teknologi tepat guna, publikasi, atau HKI.")}
          {narrative("indicator", "Indikator keberhasilan", "Tulis ukuran capaian untuk masing-masing solusi atau luaran.")}
        </fieldset>
        <fieldset disabled={pending} className="min-w-0 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">{sister ? "F. Daftar Pustaka" : "H. Daftar Pustaka"}</legend>
          {narrative("references", "Pustaka yang dikutip", sister ? "Gunakan APA style sesuai template Sister School." : "Gunakan nomor menurut urutan pengutipan (gaya Vancouver).")}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button data-action-tone="positive" type="submit" disabled={pending}><Save size={15} aria-hidden="true" /> {pending ? "Menyimpan…" : "Simpan draf"}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => { setDraft(undefined); setError(""); }}>Batal</Button>
          <Button data-action-tone="info" type="button" variant="outline" disabled={pending} onClick={() => setPreview(draft)}>
            <Eye size={15} aria-hidden="true" /> Pratinjau / PDF Usulan PkM
          </Button>
        </div>
      </form></CardContent>
    </Card>}
    {preview && <CommunityPrintPreview draft={preview} institutionName={institutionName} teamOptions={teamOptions} onClose={() => setPreview(undefined)} />}
  </div>;
}
