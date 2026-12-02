"use client";

import { Pencil, Plus, Printer, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { confirmRemoval } from "../confirm-removal";
import { encodeEvidence } from "../laporan/journal-evidence";
import { CommunityExpenses, CommunityFundingTotals, EvidenceLinks, type JournalEntry } from "./expenses";
import { CommunityFinalDocument, reportFields, reportLinks, populateFinalReport, type FinalReport } from "./final-template";
import { ScheduleFields } from "./schedule-fields";
import { CommunitySatisfactionForm } from "../laporan/satisfaction-form";
import { PrintPreviewDialog } from "../penelitian/print-preview-dialog";
import { budgetFormat, budgetGroups, requestCommunity, type Draft, type TeamOptions } from "./proposal-data";

type Institution = { id: number; name: string };
type Kind = "journal" | "final";
const titles = { journal: "Catatan Harian Pengabdian", final: "Laporan Akhir Pengabdian" };

export function CommunityActivityPanel({ institutions, kind }: { institutions: Institution[]; kind: Kind }) {
  const [tenant, setTenant] = useState(institutions[0]?.id ?? 0);
  const institution = institutions.find(item => item.id === tenant);
  return <div className="space-y-4">
    {institutions.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">
      Institusi <select value={tenant} onChange={event => {
        if (!document.querySelector("[data-community-editing]") || window.confirm("Ada isian yang belum selesai. Ganti institusi?")) setTenant(Number(event.target.value));
      }}>
        {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {institution
      ? <ActivityWorkspace key={`${tenant}-${kind}`} institution={institution} kind={kind} />
      : <p>Belum ada institusi aktif dengan izin Pengabdian.</p>}
  </div>;
}

function ActivityWorkspace({ institution, kind }: { institution: Institution; kind: Kind }) {
  const [items, setItems] = useState<Draft[]>();
  const [projectId, setProjectId] = useState<number>();
  const [error, setError] = useState("");
  const [survey, setSurvey] = useState(false);
  const [surveySignature, setSurveySignature] = useState({ city: "", date: "", position: "", name: "" });
  const endpoint = `/api/v1/iam/institutions/${institution.id}/community`;
  const project = items?.find(item => item.id === projectId) ?? items?.[0];

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<Draft[]>(endpoint, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setItems(rows.filter(row => row.submittedAt)); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint]);

  const writable = kind === "journal" ? !!project?.allowJournal : !!project?.allowFinal;
  return <div className="space-y-4">
    <Card>
      <CardHeader><CardTitle>{titles[kind]}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!items && !error && <p role="status" className="text-sm text-muted-foreground">Memuat usulan yang telah diajukan…</p>}
        {items?.length === 0 && <p className="text-sm text-muted-foreground">Ajukan proposal Pengabdian agar kegiatan muncul di sini.</p>}
        {project && <>
          <label className="block space-y-1 text-sm">
            <span>Usulan Pengabdian</span>
            <select className="block w-full rounded-md border border-input bg-background p-2" value={project.id} onChange={event => {
              if (!document.querySelector("[data-community-editing]") || window.confirm("Ada isian yang belum selesai. Ganti usulan?")) setProjectId(Number(event.target.value));
            }}>
              {items?.map(item => <option key={item.id} value={item.id}>{item.title}{item.period && ` · ${item.period}`}</option>)}
            </select>
          </label>
          {!writable && <p className="text-sm text-muted-foreground">{project.fundingRequired && project.fundingDecision !== "funded" ? "Pengisian tersedia untuk usulan yang telah ditetapkan didanai." : "Pengisian belum diaktifkan oleh Admin LPPM untuk periode hibah ini."}</p>}
          {kind === "journal"
            ? <CommunityJournal key={project.id} endpoint={`${endpoint}/${project.id}/journal`} writable={writable} />
            : <CommunityFinal key={project.id} endpoint={`${endpoint}/${project.id}/final`} writable={writable} project={project} institutionName={institution.name} teamEndpoint={`${endpoint}/team-options`} journalEndpoint={`${endpoint}/${project.id}/journal`} />}
        </>}
      </CardContent>
    </Card>
    {kind === "final" && <Card>
      <CardHeader><CardTitle>Instrumen Kepuasan Mitra Pengabdian</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Kota (TTD)" placeholder="Contoh: Sidoarjo" value={surveySignature.city} onChange={e => setSurveySignature(s => ({ ...s, city: e.target.value }))} />
          <Input label="Tanggal (TTD)" placeholder="Contoh: 2 Desember 2026" value={surveySignature.date} onChange={e => setSurveySignature(s => ({ ...s, date: e.target.value }))} />
          <Input label="Jabatan (TTD)" placeholder="Contoh: Ketua Mitra" value={surveySignature.position} onChange={e => setSurveySignature(s => ({ ...s, position: e.target.value }))} />
          <Input label="Nama Penanda Tangan" placeholder="Nama lengkap responden" value={surveySignature.name} onChange={e => setSurveySignature(s => ({ ...s, name: e.target.value }))} />
        </div>
        <Button type="button" variant="outline" onClick={() => setSurvey(true)}>
          <Printer size={15} aria-hidden="true" /> Pratinjau / PDF Instrumen Kepuasan
        </Button>
      </CardContent>
    </Card>}
    {survey && <PrintPreviewDialog title="Instrumen Kepuasan Mitra Pengabdian" onClose={() => setSurvey(false)}>
      <CommunitySatisfactionForm institutionName={institution.name} signature={surveySignature} />
    </PrintPreviewDialog>}
  </div>;
}

const journalFields = [["activity", "Kegiatan"], ["result", "Hasil"], ["obstacle", "Kendala"]] as const;
const blankEntry: JournalEntry = {
  id: 0, revision: 0, date: "", activity: "", result: "", obstacle: "",
  progress: null, category: "", amount: "", fileNumber: "", evidence: [],
};

function CommunityJournal({ endpoint, writable }: { endpoint: string; writable: boolean }) {
  const [entries, setEntries] = useState<JournalEntry[]>();
  const [editing, setEditing] = useState<JournalEntry>();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<JournalEntry[]>(endpoint, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setEntries(rows); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint]);

  async function change(entry: JournalEntry, removing: boolean) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      if (removing && !(await confirmRemoval("Hapus catatan harian?", entry.activity))) return;
      const method = removing ? "DELETE" : entry.id ? "PUT" : "POST";
      const payload = removing ? { revision: entry.revision } : { ...entry, files: await Promise.all(files.map(encodeEvidence)) };
      await requestCommunity(entry.id ? `${endpoint}/${entry.id}` : endpoint, undefined, method, payload);
      setEditing(undefined);
      setFiles([]);
      setEntries(await requestCommunity<JournalEntry[]>(endpoint));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return <div className="space-y-4">
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!entries && !error && <p role="status" className="text-sm text-muted-foreground">Memuat catatan harian…</p>}
    {writable && !editing && <Button type="button" disabled={pending || !entries} onClick={() => setEditing(blankEntry)}>
      <Plus size={15} aria-hidden="true" /> Tambah Catatan
    </Button>}
    {editing && <form data-community-editing="" className="space-y-3" onSubmit={event => { event.preventDefault(); void change(editing, false); }}>
      <fieldset disabled={pending} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Tanggal kegiatan" type="date" required value={editing.date} onChange={event => setEditing({ ...editing, date: event.target.value })} />
          <Input label="Persentase capaian (%)" type="number" min={0} max={100} value={editing.progress ?? ""}
            onChange={event => setEditing({ ...editing, progress: event.target.value === "" ? null : Number(event.target.value) })} />
          <label className="block space-y-1 text-sm">
            <span>Kelompok biaya</span>
            <select className="block w-full rounded-md border border-input bg-background p-2" value={editing.category}
              required={Number(editing.amount) > 0} onChange={event => setEditing({ ...editing, category: event.target.value })}>
              <option value="">Pilih kelompok biaya</option>
              {budgetGroups.map(group => <option key={group.key}>{group.label}</option>)}
              {editing.category && !budgetGroups.some(group => group.label === editing.category) && <option>{editing.category}</option>}
            </select>
          </label>
          <Input label="Nominal (Rp)" inputMode="numeric" pattern="[0-9]*" maxLength={15} value={editing.amount}
            onChange={event => setEditing({ ...editing, amount: event.target.value })} />
          <Input label="Nomor berkas / nota" maxLength={100} value={editing.fileNumber}
            onChange={event => setEditing({ ...editing, fileNumber: event.target.value })} />
        </div>
        {journalFields.map(([key, label]) => <ReportTextarea key={key} label={label} required={key === "activity"} maxLength={3000}
          value={editing[key]} onChange={value => setEditing({ ...editing, [key]: value })} />)}
        <section className="space-y-2 rounded-md border border-border p-3">
          <h3 className="text-sm font-semibold">Berkas bukti biaya</h3>
          <p className="text-xs text-muted-foreground">Unggah nota, kuitansi, atau invoice. Maksimal 3 PDF, JPG, atau PNG, masing-masing 2 MB.</p>
          <EvidenceLinks endpoint={endpoint} entry={editing} />
          <Input icon={<Upload size={15} aria-hidden="true" />} label="Tambah bukti biaya" type="file" accept="application/pdf,image/jpeg,image/png" multiple
            disabled={editing.evidence.length + files.length >= 3} onChange={event => {
              const selected = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (editing.evidence.length + files.length + selected.length > 3 || selected.some(file => file.size > 2 * 1024 * 1024)) {
                setError("Maksimal 3 berkas per catatan, masing-masing 2 MB.");
                return;
              }
              setError("");
              setFiles(previous => [...previous, ...selected]);
            }} />
          {files.map((file, index) => <div key={index} className="flex items-center justify-between gap-2 text-xs">
            <span className="wrap-anywhere">{file.name}</span>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={`Lepas ${file.name}`}
              onClick={() => setFiles(previous => previous.filter((_, i) => i !== index))}><Trash2 size={15} aria-hidden="true" /></Button>
          </div>)}
        </section>
        <div className="flex gap-2">
          <Button type="submit"><Save size={15} aria-hidden="true" /> Simpan Catatan</Button>
          <Button type="button" variant="outline" onClick={() => { setEditing(undefined); setFiles([]); }}>Batal</Button>
        </div>
      </fieldset>
    </form>}
    {entries?.length === 0 && <p className="text-sm text-muted-foreground">Belum ada catatan kegiatan.</p>}
    {!!entries?.length && <ul className="divide-y divide-border">
      {entries.map(entry => <li key={entry.id} className="space-y-2 py-3">
        <time className="text-sm font-semibold" dateTime={entry.date}>{entry.date.split("-").reverse().join("/")}</time>
        {journalFields.map(([key, label]) => entry[key] && <p className="whitespace-pre-wrap wrap-anywhere text-sm" key={key}><strong>{label}</strong><br />{entry[key]}</p>)}
        <div className="flex flex-wrap gap-x-3 text-sm">
          {entry.progress !== null && <span>Capaian {entry.progress}%</span>}
          {entry.category && <span>{entry.category} · {budgetFormat.format(BigInt(entry.amount))}</span>}
          {entry.fileNumber && <span>Nota {entry.fileNumber}</span>}
        </div>
        <EvidenceLinks endpoint={endpoint} entry={entry} />
        {writable && !editing && <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setEditing(entry)}><Pencil size={15} aria-hidden="true" /> Ubah</Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => void change(entry, true)}><Trash2 size={15} aria-hidden="true" /> Hapus</Button>
        </div>}
      </li>)}
    </ul>}
  </div>;
}

function CommunityFinal({ endpoint, writable, project, institutionName, journalEndpoint, teamEndpoint }: {
  endpoint: string; writable: boolean; project: Draft; institutionName: string; journalEndpoint: string; teamEndpoint: string;
}) {
  const sister = project.communityTemplate === "sister_school";
  const [report, setReport] = useState<FinalReport>();
  const [teamOptions, setTeamOptions] = useState<TeamOptions>();
  const [teamError, setTeamError] = useState(false);
  const [expenses, setExpenses] = useState<JournalEntry[]>();
  const [expenseError, setExpenseError] = useState("");
  const [expenseRetry, setExpenseRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<FinalReport>(endpoint, controller.signal)
      .then(data => { if (!controller.signal.aborted) setReport(populateFinalReport(data, project)); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint, project]);

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<TeamOptions>(teamEndpoint, controller.signal)
      .then(data => { if (!controller.signal.aborted) setTeamOptions(data); })
      .catch(() => { if (!controller.signal.aborted) setTeamError(true); });
    return () => controller.abort();
  }, [teamEndpoint]);

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<JournalEntry[]>(journalEndpoint, controller.signal)
      .then(rows => {
        if (!controller.signal.aborted) setExpenses(rows.filter(row => BigInt(row.amount) > BigInt(0) || row.evidence.length));
      })
      .catch(() => { if (!controller.signal.aborted) setExpenseError("Bukti Catatan Harian gagal dimuat."); });
    return () => controller.abort();
  }, [journalEndpoint, expenseRetry]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!report || pending) return;
    setPending(true);
    setError("");
    try {
      await requestCommunity(endpoint, undefined, "PUT", report);
      setReport({ ...report, revision: report.revision + 1 });
      setDirty(false);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {!report && !error && <p role="status" className="text-sm text-muted-foreground">Memuat laporan akhir…</p>}
    {report && <form onSubmit={save} data-community-editing={dirty ? "" : undefined} className="space-y-3">
      <fieldset className="space-y-3" disabled={pending || !writable}>
        {reportFields(sister).map(([key, label, maxWords]) => <div key={key} className="space-y-3">
          {sister && key === "conclusion" && <section className="space-y-2 rounded-md border border-border p-3">
            <h3 className="text-sm font-semibold">E. Jadwal Pelaksanaan</h3>
            <ScheduleFields rows={report.data.schedule ?? []} onChange={schedule => {
              setDirty(true); setSaved(false); setReport({ ...report, data: { ...report.data, schedule } });
            }} />
          </section>}
          {key === "results" && <section className="space-y-1 rounded-md border border-border p-3">
            <h3 className="text-sm font-semibold">E. Jadwal Pelaksanaan</h3>
            {(project.data.schedule?.length ?? 0) > 0 ? <ul className="list-disc pl-5 text-sm">
              {project.data.schedule?.map(({ activity, from, to }, index) => <li key={index}>{activity} · Bulan {from === to ? from : `${from}–${to}`}</li>)}
            </ul> : <p className="text-sm text-muted-foreground">Belum ada jadwal pada usulan.</p>}
          </section>}
          <ReportTextarea label={label} maxLength={16000} hint={maxWords ? `Maksimal ${maxWords.toLocaleString("id-ID")} kata sesuai template.` : undefined}
            value={report.data[key] ?? ""}
            onChange={value => { setDirty(true); setSaved(false); setReport({ ...report, data: { ...report.data, [key]: value } }); }} />
        </div>)}
        <ReportTextarea label="Catatan penggunaan dana (opsional)" maxLength={16000} value={report.data.budget ?? ""}
          onChange={value => { setDirty(true); setSaved(false); setReport({ ...report, data: { ...report.data, budget: value } }); }} />
      </fieldset>
      <section className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold">L.1 Laporan Penggunaan Dana (LPJ)</h3>
        <p className="text-xs text-muted-foreground">Nominal dan bukti biaya diambil dari Catatan Harian usulan ini.</p>
        {expenses ? <><CommunityFundingTotals budget={project.data.budget} approved={project.approvedBudget} entries={expenses} /><CommunityExpenses endpoint={journalEndpoint} entries={expenses} /></> : expenseError
          ? <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{expenseError}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => { setExpenseError(""); setExpenseRetry(value => value + 1); }}>Muat ulang bukti</Button>
          </div>
          : <p role="status" className="text-sm text-muted-foreground">Memuat bukti Catatan Harian…</p>}
      </section>
      <fieldset className="space-y-3" disabled={pending || !writable}>
        {reportLinks(sister).map(([key, label, hint]) => <div className="space-y-1" key={key}>
          <Input label={label} type="url" maxLength={2048} value={report.data[key] ?? ""} placeholder="https://"
            onChange={event => {
              setDirty(true);
              setSaved(false);
              setReport({ ...report, data: { ...report.data, [key]: event.target.value } });
            }} />
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>)}
      </fieldset>
      {sister && <a className="block text-sm text-primary underline" href="/templates/sister-school/survei-kepuasan-mitra.docx" download>
        Unduh survei kepuasan mitra
      </a>}
      {teamError && <p role="alert" className="text-sm text-destructive">Identitas dan pejabat pengesahan gagal dimuat. Muat ulang halaman untuk membuka pratinjau.</p>}
      <div className="flex flex-wrap gap-2">
        {writable && <Button type="submit" disabled={pending || !dirty}><Save size={15} aria-hidden="true" /> Simpan Draf Laporan</Button>}
        <Button type="button" variant="outline" disabled={pending || !expenses || !teamOptions} onClick={() => setPrinting(true)}><Printer size={15} aria-hidden="true" /> Pratinjau / PDF</Button>
      </div>
      {saved && <p role="status" className="text-sm">Laporan akhir tersimpan.</p>}
    </form>}
    {printing && report && expenses && teamOptions && <PrintPreviewDialog title={titles.final} onClose={() => setPrinting(false)}>
      <CommunityFinalDocument project={project} institutionName={institutionName} teamOptions={teamOptions}
        data={report.data} journalEndpoint={journalEndpoint} expenses={expenses} />
    </PrintPreviewDialog>}
  </div>;
}

function ReportTextarea({ label, value, onChange, maxLength, required, hint }: {
  label: string; value: string; onChange: (value: string) => void; maxLength: number; required?: boolean; hint?: string;
}) {
  return <label className="block space-y-1 text-sm">
    <span>{label}</span>
    {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    <textarea rows={4} maxLength={maxLength} required={required} value={value} onChange={event => onChange(event.target.value)}
      className="block w-full rounded-md border border-input bg-background p-2" />
  </label>;
}
