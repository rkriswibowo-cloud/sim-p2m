import { Download } from "lucide-react";
import { budgetFormat } from "./proposal-data";

type Evidence = { name: string; mime: string };
export type JournalEntry = {
  id: number; revision: number; date: string; activity: string; result: string; obstacle: string;
  progress: number | null; category: string; amount: string; fileNumber: string; evidence: Evidence[];
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });

function evidenceURL(endpoint: string, id: number, index: number) {
  return `${endpoint}/${id}/evidence/${index + 1}`;
}

export function EvidenceLinks({ endpoint, entry }: { endpoint: string; entry: JournalEntry }) {
  if (!entry.evidence.length) return null;
  return <ul className="space-y-1">
    {entry.evidence.map((file, index) => <li key={index}>
      <a href={evidenceURL(endpoint, entry.id, index)} download className="inline-flex items-start gap-1 break-all text-brand underline">
        <Download size={13} aria-hidden="true" className="mt-0.5 shrink-0 print:hidden" /> {file.name}
      </a>
    </li>)}
  </ul>;
}

export function CommunityExpenses({ endpoint, entries, printing = false }: { endpoint: string; entries: JournalEntry[]; printing?: boolean }) {
  if (!entries.length && !printing) return <p className="text-sm">Belum ada pengeluaran atau bukti biaya di Catatan Harian.</p>;
  const total = entries.reduce((sum, entry) => sum + BigInt(entry.amount), BigInt(0));
  const cell = printing ? "border border-black p-1 align-top" : "align-top";
  const imageEntries = printing ? entries.filter(entry => entry.evidence.some(file => file.mime.startsWith("image/"))) : [];
  return <div className="space-y-3">
    <div className={printing ? undefined : "overflow-x-auto"}>
      {printing ? <table className="w-full table-fixed border-collapse border border-black text-xs">
        <colgroup><col className="w-[7%]" /><col className="w-[26%]" /><col className="w-[27%]" /><col className="w-[10%]" /><col className="w-[15%]" /><col className="w-[15%]" /></colgroup>
        <thead><tr>{["No.", "Kebutuhan", "Justifikasi Anggaran", "Jumlah", "Harga", "Total Harga"].map(label =>
          <th key={label} scope="col" className={`${cell} text-left`}>{label}</th>
        )}</tr></thead>
        <tbody>{entries.length === 0 && Array.from({ length: 3 }, (_, row) => <tr key={row}>
          {Array.from({ length: 6 }, (_, column) => <td key={column} className={cell} />)}
        </tr>)}
        {entries.map((entry, index) => <tr key={entry.id}>
          <td className={cell}>{index + 1}</td>
          <td className={`${cell} wrap-anywhere`}>
            <p>{entry.activity}</p><p>{dateFormat.format(new Date(entry.date))}</p>
          </td>
          <td className={`${cell} wrap-anywhere`}>
            <p>{entry.category || "—"}</p>
            {entry.fileNumber && <p>Nota {entry.fileNumber}</p>}
            <EvidenceLinks endpoint={endpoint} entry={entry} />
          </td>
          <td className={`${cell} text-center`}>1</td>
          <td className={`${cell} text-right tabular-nums`}>{budgetFormat.format(BigInt(entry.amount))}</td>
          <td className={`${cell} text-right tabular-nums`}>{budgetFormat.format(BigInt(entry.amount))}</td>
        </tr>)}</tbody>
        <tfoot><tr>
          <th scope="row" colSpan={5} className={`${cell} text-right`}>Total realisasi</th>
          <td className={`${cell} text-right font-bold tabular-nums`}>{budgetFormat.format(total)}</td>
        </tr></tfoot>
      </table> : <table className="workspace-table w-full min-w-[38rem] text-sm">
        <colgroup><col className="w-[17%]" /><col className="w-[25%]" /><col className="w-[18%]" /><col className="w-[18%]" /><col className="w-[22%]" /></colgroup>
        <thead><tr>{["Tanggal", "Kegiatan / kebutuhan", "Kelompok biaya", "Nominal", "No. nota / bukti"].map(label =>
          <th key={label} scope="col" className={`${cell} text-left`}>{label}</th>
        )}</tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.id}>
          <td className={cell}>{dateFormat.format(new Date(entry.date))}</td>
          <td className={`${cell} wrap-anywhere`}>{entry.activity}</td>
          <td className={`${cell} wrap-anywhere`}>{entry.category || "—"}</td>
          <td className={`${cell} text-right tabular-nums`}>{budgetFormat.format(BigInt(entry.amount))}</td>
          <td className={`${cell} wrap-anywhere`}>
            <p>{entry.fileNumber || "—"}</p>
            <EvidenceLinks endpoint={endpoint} entry={entry} />
          </td>
        </tr>)}</tbody>
        <tfoot><tr>
          <th scope="row" colSpan={3} className={`${cell} text-right`}>Total realisasi</th>
          <td className={`${cell} text-right font-bold tabular-nums`}>{budgetFormat.format(total)}</td>
          <td className={cell} />
        </tr></tfoot>
      </table>}
    </div>
    {!!imageEntries.length && <section className="space-y-3">
      <h3 className="font-bold">Lampiran Bukti Nota</h3>
      {imageEntries.flatMap(entry => entry.evidence.map((file, index) => file.mime.startsWith("image/") && (
        <figure key={`${entry.id}-${index}`} className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={evidenceURL(endpoint, entry.id, index)} alt={file.name} className="mx-auto max-h-[150mm] max-w-full object-contain" />
          <figcaption className="wrap-anywhere text-xs">{file.name} · {entry.activity}{entry.fileNumber && ` · Nota ${entry.fileNumber}`}</figcaption>
        </figure>
      )))}
    </section>}
  </div>;
}

export function CommunityFundingTotals({ budget, approved, entries }: { budget: string; approved?: string; entries: JournalEntry[] }) {
  const realized = entries.reduce((total, entry) => total + BigInt(entry.amount), BigInt(0));
  const difference = approved == null ? null : realized - BigInt(approved);
  const totals = [
    ["RAB Usulan", BigInt(budget || "0")], ["Dana Disetujui", approved == null ? null : BigInt(approved)],
    ["Realisasi", realized], ["Selisih (Realisasi − Dana Disetujui)", difference],
  ] as const;
  return <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
    {totals.map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd className="font-semibold tabular-nums">{value == null ? "—" : budgetFormat.format(value)}</dd>
    </div>)}
  </dl>;
}
