"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, json } from "../penelitian/view";

type Program = "research" | "community";
type Recommendation = {
  id: number; decision: string; amount?: string; note: string; state: string; author: string; authorRole: string;
  recommendedAt: string; resolver: string; resolvedAt: string; resolutionNote: string; mine: boolean;
};
type Proposal = {
  id: number; title: string; owner: string; scheme: string; period: string; revision: number;
  selection: string; selectionNote: string; decision: string; budget: string; cap: string; approved?: string;
  own: boolean; reviewRequired: boolean; reviewerId?: number; recommendation?: Recommendation;
};
type Queue = {
  items: Proposal[]; next: number; canVerify: boolean; canRecommend: boolean; canApprove: boolean; canReview: boolean;
  actorId: number; reviewers: { id: number; name: string }[];
};

const labels: Record<string, string> = {
  submitted: "Terkirim", admin_verified: "Lolos Administrasi", admin_revision: "Revisi Administrasi",
  rejected_admin: "Ditolak Administrasi", under_review: "Dalam Review", review_completed: "Review Selesai",
  review_revision: "Revisi Pasca-Review", withdrawn: "Ditarik",
  funded: "Didanai", not_funded: "Tidak Didanai", pending: "Menunggu", approved: "Disetujui", returned: "Dikembalikan",
};
const idr = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const money = (amount?: string) => amount ? idr.format(BigInt(amount)) : "—";

export function FundingApprovalPanel({ endpoint, readOnly, canReadResearch }: { endpoint: string; readOnly: boolean; canReadResearch: boolean }) {
  const [program, setProgram] = useState<Program>(canReadResearch ? "research" : "community");
  return <div className="space-y-3">
    {canReadResearch && <nav aria-label="Program pendanaan" className="flex gap-2">
      <Button type="button" variant={program === "research" ? "default" : "outline"} aria-pressed={program === "research"} onClick={() => setProgram("research")}>Penelitian</Button>
      <Button type="button" variant={program === "community" ? "default" : "outline"} aria-pressed={program === "community"} onClick={() => setProgram("community")}>Pengabdian</Button>
    </nav>}
    <FundingQueue key={program} endpoint={endpoint} program={program} readOnly={readOnly} />
  </div>;
}

function FundingQueue({ endpoint, program, readOnly }: { endpoint: string; program: Program; readOnly: boolean }) {
  const [queue, setQueue] = useState<Queue>();
  const [selection, setSelection] = useState<number>();
  const [pages, setPages] = useState([0]);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const cursor = pages[pages.length - 1];
  const selected = queue?.items.find(item => item.id === selection);

  useEffect(() => {
    const controller = new AbortController();
    void api<Queue>(`${endpoint}?program=${program}&before=${cursor}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setQueue(data); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint, program, cursor, reload]);

  function page(next: number[]) {
    setError("");
    setSelection(undefined);
    setQueue(undefined);
    setPages(next);
  }

  return <Card>
    <CardHeader><CardTitle>{program === "research" ? "Approval Pendanaan Penelitian" : "Seleksi dan Pendanaan Pengabdian"}</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {!error && !queue && <p role="status" className="text-sm">Memuat pengajuan…</p>}
      {queue?.items.length === 0 && <p className="text-sm">Belum ada pengajuan dalam antrean.</p>}
      {!!queue?.items.length && <div className="overflow-x-auto">
        <table className="workspace-table w-full min-w-[44rem] text-sm">
          <thead><tr><th scope="col">Usulan</th><th scope="col">Skema dan periode</th><th scope="col">Seleksi</th><th scope="col">Persetujuan</th><th scope="col">Keputusan</th></tr></thead>
          <tbody>{queue.items.map(item => <tr key={item.id}>
            <td><button type="button" className="text-primary text-left underline" onClick={() => setSelection(item.id)}>{item.title}</button><p className="text-xs text-muted-foreground">{item.owner}</p></td>
            <td>{item.scheme} · {item.period}</td>
            <td>{labels[item.selection] ?? item.selection}</td>
            <td>{item.recommendation?.state === "pending" ? "Menunggu Persetujuan" : item.recommendation ? labels[item.recommendation.state] : "—"}</td>
            <td>{labels[item.decision] ?? "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {queue && (pages.length > 1 || !!queue.next) && <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={pages.length === 1} onClick={() => page(pages.slice(0, -1))}>Sebelumnya</Button>
        <Button type="button" variant="outline" disabled={!queue.next} onClick={() => page([...pages, queue.next])}>Berikutnya</Button>
      </div>}
      {queue && selected && <FundingDetail key={selected.id} endpoint={endpoint} program={program} proposal={selected} queue={queue}
        readOnly={readOnly} refresh={() => setReload(value => value + 1)} />}
    </CardContent>
  </Card>;
}

function FundingDetail({ endpoint, program, proposal, queue, readOnly, refresh }: {
  endpoint: string; program: Program; proposal: Proposal; queue: Queue; readOnly: boolean; refresh: () => void;
}) {
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Recommendation[]>();
  const [detail, setDetail] = useState<Record<string, unknown>>();
  const rec = proposal.recommendation;
  const editable = !readOnly && !proposal.own && proposal.decision === "pending" && rec?.state !== "pending";
  const ready = proposal.selection === "review_completed" || (proposal.selection === "admin_verified" && !proposal.reviewRequired);
  const url = `${endpoint}/${proposal.id}`;
  const recommendationCap = BigInt(proposal.budget) < BigInt(proposal.cap) ? proposal.budget : proposal.cap;
  const admin = queue.canVerify || queue.canRecommend || queue.canApprove;

  async function send(action: string, body: object) {
    setBusy(true); setError(""); setMessage("");
    try {
      await api(`${url}/${action}?program=${program}`, json("POST", body));
      setNote(""); setAmount(""); setHistory(undefined); setMessage("Tindakan tersimpan."); refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  }

  return <section className="space-y-3 rounded-lg border border-border p-3">
    <h3 className="font-semibold">{proposal.title}</h3>
    <p className="text-sm">{proposal.owner} · {proposal.scheme} · {proposal.period}</p>
    <dl className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
      {([["RAB Usulan", proposal.budget], ["Pagu Skema", proposal.cap], ["Rekomendasi", rec?.amount], ["Dana Disetujui", proposal.approved]] as const).map(([label, value]) =>
        <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{money(value)}</dd></div>)}
    </dl>
    {proposal.own && <p className="text-sm">Tindakan atas usulan milik sendiri harus dilakukan oleh pejabat lain.</p>}
    {program === "community" && <>
      <p className="text-sm">Review substansi {proposal.reviewRequired ? "wajib" : "nonaktif"}.</p>
      {proposal.selectionNote && <p className="whitespace-pre-wrap text-sm">{proposal.selectionNote}</p>}
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
        void api<Record<string, unknown>>(`${url}/community-detail`).then(setDetail).catch((err: Error) => setError(err.message));
      }}>Lihat isi usulan</Button>
      {detail && <dl className="space-y-2 text-sm">
        {([["Mitra", "partner"], ["Lokasi", "location"], ["Pendahuluan", "introduction"], ["Permasalahan Prioritas", "need"], ["Solusi", "solution"], ["Metode", "plan"], ["IPTEKS", "technology"], ["Luaran", "outcome"]] as const).map(([label, key]) =>
          <div key={key}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap wrap-anywhere">{typeof detail[key] === "string" && detail[key] ? detail[key] : "—"}</dd></div>)}
      </dl>}
    </>}
    {rec && <div className="space-y-1 text-sm">
      <p>Rekomendasi {labels[rec.decision]} oleh {rec.author} · {date.format(new Date(rec.recommendedAt))}</p>
      {rec.note && <p className="whitespace-pre-wrap">{rec.note}</p>}
      {rec.resolver && <p>{labels[rec.state]} oleh {rec.resolver}{rec.resolutionNote && ` · ${rec.resolutionNote}`}</p>}
    </div>}
    {((editable && (queue.canVerify || queue.canRecommend || queue.canReview || queue.canApprove)) ||
      (!readOnly && !proposal.own && queue.canApprove && rec?.state === "pending" && !rec.mine)) &&
      <Input label="Catatan tindakan" maxLength={500} disabled={busy} value={note} onChange={event => setNote(event.target.value)} />}
    {editable && program === "community" && queue.canVerify && (proposal.selection === "submitted" || proposal.selection === "admin_verified") &&
      <div className="flex flex-wrap gap-2">
        {([["admin_verified", "Lolos Administrasi"], ["admin_revision", "Minta Revisi"], ["rejected_admin", "Tolak Administrasi"]] as const)
          .filter(([status]) => proposal.selection !== status)
          .map(([status, label]) => <Button key={status} type="button" size="sm" variant="outline"
            disabled={busy || (status !== "admin_verified" && !note.trim())}
            onClick={() => void send("community-selection", { status, note, revision: proposal.revision })}>{label}</Button>)}
      </div>}
    {editable && program === "community" && queue.canVerify && proposal.reviewRequired && ["admin_verified", "under_review"].includes(proposal.selection) &&
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">Reviewer
          <select value={reviewer} onChange={event => setReviewer(event.target.value)}><option value="">Pilih reviewer</option>
            {queue.reviewers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </label>
        <Button type="button" size="sm" disabled={busy || !reviewer} onClick={() => void send("community-selection",
          { status: "under_review", reviewerId: Number(reviewer), note, revision: proposal.revision })}>Tugaskan Reviewer</Button>
      </div>}
    {editable && program === "community" && queue.canReview && proposal.reviewerId === queue.actorId && proposal.selection === "under_review" &&
      <Button type="button" size="sm" disabled={busy || !note.trim()} onClick={() => void send("community-review", { note, revision: proposal.revision })}>Simpan Hasil Review</Button>}
    {editable && queue.canRecommend && ready && <div className="space-y-2">
      <Input label="Nominal rekomendasi (Rp)" type="number" min="1" max={recommendationCap} step="1" value={amount} onChange={event => setAmount(event.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !/^[0-9]+$/.test(amount) || BigInt(amount) < BigInt(1) || BigInt(amount) > BigInt(recommendationCap)}
          onClick={() => void send("recommend", { decision: "funded", amount, note, revision: proposal.revision })}>Rekomendasikan Didanai</Button>
        <Button type="button" variant="outline" disabled={busy || !note.trim()} onClick={() => void send("recommend",
          { decision: "not_funded", amount: "", note, revision: proposal.revision })}>Rekomendasikan Tidak Didanai</Button>
      </div>
    </div>}
    {!readOnly && queue.canApprove && !proposal.own && rec?.state === "pending" && (rec.mine ?
      <p className="text-sm">Rekomendasi ini harus diputuskan oleh akun lain yang berwenang.</p> :
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => {
          if (window.confirm("Tetapkan rekomendasi ini sebagai keputusan pendanaan final?")) void send("resolve", { recommendationId: rec.id, action: "approve", note });
        }}>Setujui Keputusan Final</Button>
        <Button type="button" variant="outline" disabled={busy || !note.trim()} onClick={() => void send("resolve",
          { recommendationId: rec.id, action: "return", note })}>Kembalikan Rekomendasi</Button>
      </div>)}
    {admin && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
      if (history) { setHistory(undefined); return; }
      void api<Recommendation[]>(`${url}/history?program=${program}`).then(setHistory).catch((err: Error) => setError(err.message));
    }}>{history ? "Tutup riwayat" : "Lihat riwayat pendanaan"}</Button>}
    {history && <ul className="space-y-2 text-sm">{history.length === 0 ? <li>Belum ada riwayat.</li> : history.map(item => <li key={item.id}>
      {date.format(new Date(item.recommendedAt))} · {item.author} ({item.authorRole}) · {labels[item.decision]} · {money(item.amount)} · {labels[item.state]}
      {item.note && <p>{item.note}</p>}
      {item.resolver && <p>{item.resolver} · {date.format(new Date(item.resolvedAt))}{item.resolutionNote && ` · ${item.resolutionNote}`}</p>}
    </li>)}</ul>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
