import type { ReactNode } from "react";
import type { Draft, TeamOptions } from "./proposal-data";
import "./proposal-cover.css";
import "./proposal-body.css";

export function ProposalSection({ title, guidance, children }: { title: string; guidance?: ReactNode; children?: ReactNode }) {
  return <section className="community-proposal-section">
    <h2 className="community-proposal-section-title">{title}</h2>
    {guidance && <div className="community-proposal-guidance">{guidance}</div>}
    {children}
  </section>;
}

export function Response({ children }: { children: ReactNode }) {
  return <div className="community-proposal-response">{children}</div>;
}

export function Narrative({ value, lines = 5 }: { value?: string; lines?: number }) {
  const text = value?.trim();
  return text ? <p className="whitespace-pre-wrap wrap-anywhere">{text}</p> : (
    <div className="community-proposal-writing-lines" aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => <div key={index} />)}
    </div>
  );
}

export function Annex({ title, guidance, children }: { title: string; guidance?: string; children?: ReactNode }) {
  return <section className="community-proposal-annex">
    <h3>{title}</h3>
    {guidance && <p>{guidance}</p>}
    {children}
  </section>;
}

export function CommunityPrintCover({ draft, institutionName, teamOptions, heading }: {
  draft: Draft;
  institutionName: string;
  teamOptions?: TeamOptions;
  heading: ReactNode;
}) {
  return <div className="community-proposal-cover-page">
    <header className="community-proposal-cover">
      <div className="community-proposal-cover-logos">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/pkm-logo-uam.png" width={768} height={307} alt="Universitas Anwar Medika" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/pkm-logo-diktisaintek.png" width={384} height={344} alt="Diktisaintek Berdampak" />
      </div>
      <div className="community-proposal-cover-title">
        <p>{heading}</p>
        <h1>{draft.title.trim() || "[Judul Pengabdian]"}</h1>
        <p>{teamOptions?.chair.nuptk || "[NUPTK]"} {teamOptions?.chair.name || "[Nama Lengkap dan Gelar]"}</p>
      </div>
      <div className="community-proposal-cover-institution">
        <p>{teamOptions?.chair.program || "[Program Studi]"}</p>
        <p>{teamOptions?.chair.faculty || "[Nama Fakultas]"}</p>
        <p>{institutionName || "[Universitas]"}</p>
        <p>{draft.proposalYear || "[Tahun]"}</p>
      </div>
      <footer className="community-proposal-cover-footer">
        <p>www.uam.ac.id</p>
        <address>
          <p>UNIVERSITAS ANWAR MEDIKA</p>
          <p>Jalan Raya By Pass Krian KM. 33 Balongbendo Sidoarjo 61263</p>
          <p>Telp. (031) 99892096 - 082233362014</p>
          <p>Email univ.anwarmedika@uam.ac.id</p>
        </address>
      </footer>
    </header>
  </div>;
}

export function CommunityDocumentHeading({ draft, institutionName, heading }: {
  draft: Draft;
  institutionName: string;
  heading: string;
}) {
  const academicYear = draft.period?.match(/\b\d{4}\s*\/\s*\d{4}\b/)?.[0] || draft.proposalYear;
  return <header className="community-proposal-body-heading">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/images/pkm-logo-uam.png" width={768} height={307} alt="Universitas Anwar Medika" />
    <div>
      <h2>{heading}{draft.communityTemplate !== "sister_school" && <><br />PENGABDIAN KEPADA MASYARAKAT</>}</h2>
      <p>{institutionName || "Universitas Anwar Medika"}</p>
      <p>TAHUN {academicYear || "[Tahun Akademik]"}</p>
    </div>
  </header>;
}

export function CommunitySchedule({ data, weekly = false }: { data: Pick<Draft["data"], "schedule" | "startsOn" | "endsOn">; weekly?: boolean }) {
  const periods = Array.from({ length: weekly ? 12 : 8 }, (_, index) => index + 1);
  const schedule = data.schedule ?? [];
  return <div className="space-y-2">
    <p className="text-center font-bold">RENCANA JADWAL PELAKSANAAN KEGIATAN</p>
    {(data.startsOn || data.endsOn) && <p>{data.startsOn || "—"} s.d. {data.endsOn || "—"}</p>}
    <table className="w-full table-fixed border-collapse border border-black text-xs">
      <colgroup><col className="w-[7%]" /><col className="w-[45%]" />{periods.map(month => <col key={month} />)}</colgroup>
      <thead>
        <tr><th rowSpan={2} scope="col" className="border border-black p-1">No.</th><th rowSpan={2} scope="col" className="border border-black p-1">Nama Kegiatan</th>
          <th colSpan={periods.length} scope="colgroup" className="border border-black p-1">{weekly ? "Minggu" : "Bulan"}</th></tr>
        <tr>{periods.map(month => <th key={month} scope="col" className="border border-black p-1">{month}</th>)}</tr>
      </thead>
      <tbody>{(schedule.length ? schedule : Array.from({ length: 3 }, () => ({ activity: "", from: 0, to: 0 }))).map((row, index) => <tr key={index}>
        <td className="border border-black p-1 text-center">{index + 1}</td><td className="wrap-anywhere border border-black p-1">{row.activity}</td>
        {periods.map(month => <td key={month} className="border border-black p-1 text-center">{month >= row.from && month <= row.to ? "✓" : ""}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
