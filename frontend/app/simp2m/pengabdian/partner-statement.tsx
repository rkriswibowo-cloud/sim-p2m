"use client";

import { Download, Printer, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PrintPreviewDialog } from "../penelitian/print-preview-dialog";
import { requestCommunity, type Draft, type PartnerStatement, type TeamOptions } from "./proposal-data";

type Institution = { id: number; name: string };

const fields = [
  ["name", "Nama penandatangan mitra", 200, true, "text"],
  ["institution", "Instansi / sekolah", 200, true, "text"],
  ["position", "Jabatan", 120, true, "text"],
  ["address", "Alamat mitra", 300, true, "text"],
  ["phone", "Nomor HP", 40, true, "tel"],
  ["studyProgram", "Program studi pengusul", 200, true, "text"],
  ["supportForm", "Bentuk dukungan", 200, true, "text"],
  ["inKind", "Dukungan non-tunai (in kind)", 300, false, "text"],
  ["inCash", "Dukungan tunai (in cash)", 120, false, "text"],
  ["city", "Tempat penandatanganan", 100, true, "text"],
  ["date", "Tanggal penandatanganan", undefined, true, "date"],
] as const;

const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

export function PartnerStatementPanel({ institutions }: { institutions: Institution[] }) {
  const [tenant, setTenant] = useState(institutions[0]?.id ?? 0);
  const institution = institutions.find(item => item.id === tenant);
  return <div className="space-y-4">
    {institutions.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">
      Institusi
      <select value={tenant} onChange={event => {
        if (!document.querySelector("[data-community-editing]") || window.confirm("Ada isian yang belum disimpan. Ganti institusi?")) {
          setTenant(Number(event.target.value));
        }
      }}>
        {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {institution ? <StatementWorkspace key={tenant} institution={institution} /> : <p>Belum ada institusi aktif dengan izin Pengabdian.</p>}
  </div>;
}

function StatementWorkspace({ institution }: { institution: Institution }) {
  const endpoint = `/api/v1/iam/institutions/${institution.id}/community`;
  const [items, setItems] = useState<Draft[]>();
  const [studyProgram, setStudyProgram] = useState<string>();
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number>();
  const project = items?.find(item => item.id === selected) ?? items?.[0];

  useEffect(() => {
    const controller = new AbortController();
    void requestCommunity<Draft[]>(endpoint, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setItems(rows.filter(row => row.communityTemplate === "sister_school")); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    void requestCommunity<TeamOptions>(endpoint + "/team-options", controller.signal)
      .then(team => { if (!controller.signal.aborted) setStudyProgram(team.chair.program ?? ""); })
      .catch(() => { if (!controller.signal.aborted) setStudyProgram(""); });
    return () => controller.abort();
  }, [endpoint]);

  return <Card>
    <CardHeader><CardTitle>Surat Pernyataan Mitra Sister School</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!error && (!items || (!!project && studyProgram === undefined)) && <p role="status" className="text-sm text-muted-foreground">Memuat usulan Sister School…</p>}
      {items?.length === 0 && <p className="text-sm text-muted-foreground">Simpan draf proposal Sister School di tab Usulan Proposal untuk mulai mengisi surat.</p>}
      {project && <>
        <label className="block space-y-1 text-sm">
          <span>Usulan Sister School</span>
          <select className="block w-full rounded-md border border-input bg-background p-2" value={project.id} onChange={event => {
            if (!document.querySelector("[data-community-editing]") || window.confirm("Ada isian yang belum disimpan. Ganti usulan?")) {
              setSelected(Number(event.target.value));
            }
          }}>
            {items?.map(item => <option key={item.id} value={item.id}>{item.title} · {item.submittedAt ? "Diajukan" : "Draf"}</option>)}
          </select>
        </label>
        {studyProgram !== undefined && <StatementForm key={project.id} project={project} institutionName={institution.name}
          initialStudyProgram={studyProgram} endpoint={`${endpoint}/${project.id}/partner-statement`}
          onSaved={(statement, revision) => setItems(rows => rows?.map(row => row.id === project.id
            ? { ...row, revision, data: { ...row.data, partnerStatement: statement } } : row))} />}
      </>}
    </CardContent>
  </Card>;
}

function StatementForm({ project, institutionName, initialStudyProgram, endpoint, onSaved }: {
  project: Draft; institutionName: string; initialStudyProgram: string; endpoint: string;
  onSaved: (statement: PartnerStatement, revision: number) => void;
}) {
  const [statement, setStatement] = useState<PartnerStatement>(() => project.data.partnerStatement ?? {
    name: project.data.partnerRepresentative ?? "", institution: project.data.partner, position: "",
    address: project.data.location, phone: "", studyProgram: initialStudyProgram,
    supportForm: "", inKind: "", inCash: "", city: "", date: "",
  });
  const [printing, setPrinting] = useState(false);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const normalized = { ...statement };
    for (const [key] of fields) normalized[key] = statement[key].trim();
    try {
      await requestCommunity(endpoint, undefined, "PUT", { revision: project.revision, statement: normalized });
      onSaved(normalized, project.revision + 1);
      setStatement(normalized);
      setDirty(false);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  const canExport = !pending && !dirty && !!project.data.partnerStatement;
  return <>
    <form onSubmit={save} data-community-editing={dirty || pending ? "" : undefined} className="space-y-4">
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, label, maxLength, required, type]) =>
          <Input key={key} label={label} value={statement[key]} maxLength={maxLength} required={required} type={type}
            onChange={event => {
              setStatement({ ...statement, [key]: event.target.value });
              setDirty(true);
              setSaved(false);
            }} />)}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}><Save size={16} aria-hidden="true" /> {pending ? "Menyimpan…" : "Simpan Surat"}</Button>
        <Button type="button" variant="outline" disabled={!canExport} onClick={() => setPrinting(true)}>
          <Printer size={16} aria-hidden="true" /> Pratinjau / PDF
        </Button>
        {canExport ? <a className={buttonVariants({ variant: "outline" })} href={`${endpoint}/docx`} download>
          <Download size={16} aria-hidden="true" /> Unduh DOCX
        </a> : <Button type="button" variant="outline" disabled>
          <Download size={16} aria-hidden="true" /> Unduh DOCX
        </Button>}
      </div>
      {(dirty || !project.data.partnerStatement) && <p className="text-sm text-muted-foreground">Simpan surat untuk mencetak atau mengunduh DOCX.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {saved && <p role="status" className="text-sm">Surat pernyataan tersimpan.</p>}
    </form>
    {printing && <PrintPreviewDialog title="Surat Pernyataan Mitra" onClose={() => setPrinting(false)}>
      <PartnerStatementDocument statement={statement} institutionName={institutionName} title={project.title} />
    </PrintPreviewDialog>}
  </>;
}

export function PartnerStatementDocument({ statement, institutionName, title }: {
  statement: PartnerStatement; institutionName: string; title: string;
}) {
  const identity = [
    ["Nama", statement.name], ["Instansi", statement.institution], ["Jabatan", statement.position],
    ["Alamat", statement.address], ["Nomor Handphone", statement.phone],
  ];
  const activity = [
    ["Program Studi", statement.studyProgram], ["Nama Universitas", institutionName], ["Judul Proposal", title],
    ["Bentuk Dukungan", statement.supportForm], ["In kind", statement.inKind], ["In cash", statement.inCash],
  ];

  return <article className="mx-auto max-w-[175mm] space-y-5 text-black">
    <h1 className="text-center text-base font-bold underline">SURAT PERNYATAAN</h1>
    <p>Yang bertanda tangan di bawah ini:</p>
    <StatementDetails rows={identity} />
    <p>Dengan ini menyatakan bersedia menjadi mitra terhadap pengabdian kepada masyarakat.</p>
    <StatementDetails rows={activity} />
    <p>Saya menyatakan bahwa saya tidak memiliki afiliasi atau hubungan keluarga dengan tim pengusul. Demikian pernyataan ini saya buat dengan sebenar-benarnya untuk digunakan sebagaimana mestinya.</p>
    <div className="proposal-print-signatures ml-auto w-fit max-w-full pt-3 text-center">
      <p>{statement.city}, {dateFormat.format(new Date(`${statement.date}T00:00:00Z`))}</p>
      <p className="mt-4">(TTD + Stempel Mitra)</p>
      <p className="mt-16 font-semibold">{statement.name}</p>
    </div>
  </article>;
}

function StatementDetails({ rows }: { rows: string[][] }) {
  return <dl className="grid grid-cols-[minmax(7rem,32%)_minmax(0,1fr)] gap-x-2 gap-y-1">
    {rows.map(([label, value]) => <div key={label} className="contents">
      <dt>{label}</dt><dd className="grid grid-cols-[0.75rem_1fr]"><span>:</span><span className="whitespace-pre-wrap wrap-anywhere">{value || "—"}</span></dd>
    </div>)}
  </dl>;
}
