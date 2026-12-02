"use client";

import { CircleCheck, ClipboardList, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api as request } from "../penelitian/view";

export type RecapProgram = "research" | "community";

type Option = { id: number; name: string };
type Summary = { submitted: number; disbursed: number; completed: number; institutionWide: boolean; proposedBudget: string; years?: number[]; periods?: Option[]; schemes?: Option[] };
type SubmissionItem = { id: number; lecturer: string; title: string; scheme?: string; year?: number; period?: string; workflowStatus?: string; fundingDecision?: string; submittedAt?: string; approvedBudget?: string; approvalStatus?: string; budget: string };
type SubmissionPage = { items: SubmissionItem[]; hasNext: boolean; start: number };
const statusText: Record<string, string> = {
  draft: "Draf", submitted: "Terkirim", admin_revision: "Revisi Administrasi",
  admin_verified: "Lolos Administrasi", under_review: "Dalam Review",
  review_revision: "Revisi Pasca-Review", review_completed: "Review Selesai",
  rejected_admin: "Ditolak Administrasi", withdrawn: "Ditarik",
  funded: "Didanai", not_funded: "Tidak Didanai", pending: "Menunggu",
};
const metrics = [
  { key: "submitted", label: "Pengajuan", description: "Usulan yang sudah dikirim", icon: ClipboardList, tone: "blue" },
  { key: "disbursed", label: "Sudah cair", description: "Minimal satu tahap dana ditransfer", icon: Wallet, tone: "amber" },
  { key: "completed", label: "Sudah terlaksana", description: "Proyek dengan status selesai", icon: CircleCheck, tone: "mint" },
] as const;
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("id-ID");
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

function SubmissionHistory({ endpoint, total, year, program, filters }: { endpoint: string; total?: string; year: string; program: RecapProgram; filters: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<SubmissionPage>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams(filters);
    qs.set("page", String(page));
    void request<SubmissionPage>(`${endpoint}/submissions?${qs.toString()}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [endpoint, page, filters]);

  function move(next: number) {
    setData(undefined);
    setFailed(false);
    setPage(next);
  }

  return <Card className="workspace-panel rounded-md">
    <CardHeader className="flex flex-wrap items-start justify-between gap-2 sm:flex-row">
      <div>
        <CardTitle>Riwayat Pengajuan Dosen</CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">{year ? `Menampilkan usulan tahun anggaran ${year}` : "Menampilkan seluruh tahun anggaran"}</p>
      </div>
      <dl className="rounded-md border border-border bg-muted/40 px-3 py-2 sm:text-right">
        <dt className="text-xs text-muted-foreground">Total RAB seluruh usulan yang ditampilkan dalam rekap</dt>
        <dd className="font-semibold tabular-nums">{total === undefined ? "–" : rupiah.format(BigInt(total))}</dd>
      </dl>
    </CardHeader>
    <CardContent className="space-y-3">
      {failed && <p role="alert" className="text-sm text-destructive">Riwayat pengajuan gagal dimuat.</p>}
      {!failed && !data && <p role="status" className="text-sm text-muted-foreground">Memuat riwayat pengajuan…</p>}
      {data?.items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada usulan pada filter ini.</p>}
      {!!data?.items.length && <div className="overflow-x-auto">
        <table className="workspace-table w-full min-w-[44rem] text-left text-sm" aria-label="Riwayat Pengajuan Dosen">
          <thead><tr>
            <th scope="col" className="w-12">No.</th>
            <th scope="col">Tahun Anggaran</th>
            <th scope="col">Periode</th>
            <th scope="col">Tanggal Pengajuan</th>
            <th scope="col">Nama Dosen</th>
            <th scope="col">Judul Usulan</th>
            <th scope="col">Skema</th>
            <th scope="col">{program === "research" ? "Status Seleksi" : "Status Pengajuan"}</th>
            <th scope="col">Status Persetujuan</th>
            <th scope="col">Keputusan Pendanaan</th>
            <th scope="col" className="text-right">Dana Disetujui</th>
            <th scope="col" className="text-right">Total RAB</th>
          </tr></thead>
          <tbody>{data.items.map((item, index) => <tr key={item.id}>
              <td className="tabular-nums">{data.start + index}</td>
              <td className="whitespace-nowrap tabular-nums">{item.year || "–"}</td>
              <td>{item.period || "–"}</td>
              <td className="whitespace-nowrap">{item.submittedAt ? dateFormat.format(new Date(item.submittedAt)) : "–"}</td>
              <td>{item.lecturer}</td>
              <td className="wrap-anywhere">{item.title}</td>
              <td>{item.scheme || "–"}</td>
              <td className="whitespace-nowrap">
                <span className="workspace-status">
                  {statusText[item.workflowStatus ?? ""] || "–"}
                </span>
              </td>
              <td>{({ pending: "Menunggu Persetujuan", approved: "Disetujui", returned: "Dikembalikan" } as Record<string, string>)[item.approvalStatus ?? ""] || "–"}</td>
              <td className="whitespace-nowrap">{statusText[item.fundingDecision ?? ""] || "–"}</td>
              <td className="whitespace-nowrap text-right">{item.approvedBudget ? rupiah.format(BigInt(item.approvedBudget)) : "–"}</td>
              <td className="whitespace-nowrap text-right tabular-nums">{rupiah.format(BigInt(item.budget))}</td>
            </tr>)}</tbody>
        </table>
      </div>}
      {(page > 1 || data?.hasNext) && <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Halaman {page}</span>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page === 1} onClick={() => move(page - 1)}>Sebelumnya</Button>
          <Button type="button" size="sm" variant="outline" disabled={!data?.hasNext} onClick={() => move(page + 1)}>Berikutnya</Button>
        </div>
      </div>}
    </CardContent>
  </Card>;
}

export function ReportSummary({ endpoint, program = "research" }: { endpoint: string; program?: RecapProgram }) {
  const [year, setYear] = useState("");
  const [options, setOptions] = useState<{ years: number[]; periods: Option[]; schemes: Option[] }>({ years: [], periods: [], schemes: [] });
  const [period, setPeriod] = useState("");
  const [scheme, setScheme] = useState("");
  const [decision, setDecision] = useState("");
  const [summary, setSummary] = useState<Summary>();
  const [failed, setFailed] = useState(false);
  const qs = new URLSearchParams({ program });
  if (year) qs.set("year", year);
  if (period) qs.set("periodId", period);
  if (scheme) qs.set("schemeId", scheme);
  if (decision) qs.set("decision", decision);
  const filters = qs.toString();

  useEffect(() => {
    const controller = new AbortController();
    void request<Summary>(`${endpoint}/summary?${filters}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) { setSummary(data); setOptions({ years: data.years ?? [], periods: data.periods ?? [], schemes: data.schemes ?? [] }); } })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [endpoint, filters]);

  return <section aria-labelledby="report-summary-title" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 id="report-summary-title" className="text-base font-semibold">Rekap usulan {program === "research" ? "Penelitian" : "Pengabdian"}</h2>
        {summary && <p className="text-xs text-muted-foreground">{summary.institutionWide ? "Seluruh usulan institusi" : "Usulan saya"}</p>}
      </div>
      <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        Tahun anggaran
        <select
          aria-label="Filter tahun rekap usulan"
          value={year}
          onChange={event => { setSummary(undefined); setFailed(false); setYear(event.target.value); }}
          className="h-8 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
        >
          <option value="">Semua Tahun</option>
          {options.years.map(y => <option key={y} value={String(y)}>{y}</option>)}
        </select>
      </label>
    </div>
    <div className="flex flex-wrap gap-3">
      {([["Periode", period, setPeriod, options.periods], ["Skema", scheme, setScheme, options.schemes],
        ["Keputusan", decision, setDecision, [{ id: "pending", name: "Menunggu" }, { id: "funded", name: "Didanai" }, { id: "not_funded", name: "Tidak Didanai" }]]] as const).map(([label, value, setValue, choices]) =>
        <label key={label} className="flex items-center gap-2 text-xs font-medium text-muted-foreground">{label}
          <select value={value} onChange={event => { setSummary(undefined); setFailed(false); setValue(event.target.value); }}
            className="h-8 rounded-md border border-input bg-card px-2.5 text-xs text-foreground">
            <option value="">Semua</option>
            {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
          </select>
        </label>)}
    </div>
    {failed ? <p role="alert" className="text-sm text-destructive">Rekap usulan gagal dimuat.</p> :
      <div className="grid gap-3 sm:grid-cols-3" aria-busy={!summary}>
        {(program === "research" ? metrics : metrics.slice(0, 1)).map(({ key, label, description, icon: Icon, tone }) => <Card key={key} className="workspace-metric min-w-0 gap-0 rounded-md" data-tone={tone}>
          <CardContent className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-medium">{label}</h3>
              <p className="my-1 text-2xl font-semibold tabular-nums">{summary ? numberFormat.format(summary[key]) : "–"}</p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <Icon size={19} className="shrink-0 text-[color:var(--metric-tone)]" aria-hidden="true" />
          </CardContent>
        </Card>)}
      </div>}
    <SubmissionHistory key={filters} endpoint={endpoint} total={summary?.proposedBudget} year={year} program={program} filters={filters} />
  </section>;
}

