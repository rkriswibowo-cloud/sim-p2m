import { Fragment } from "react";
import { budgetFormat, type Draft, type TeamOptions } from "./proposal-data";

const approvalDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });
const memberNumbers = ["I", "II", "III"];

export function CommunityApprovalPage({ draft, teamOptions, report = false }: { draft: Draft; teamOptions?: TeamOptions; report?: boolean }) {
  const sister = draft.communityTemplate === "sister_school";
  const chair = teamOptions?.chair;
  const officials = teamOptions?.officials;
  const faculty = chair?.faculty?.trim();
  const deanTitle = faculty?.toLowerCase().startsWith("fakultas") ? `Dekan ${faculty}` : `Dekan Fakultas ${faculty || "…………"}`;
  const people = [
    { title: "Ketua Pelaksana", ...chair },
    ...(draft.data.members ?? []).filter(row => Number(row.id) > 0).map((row, index) => {
      const lecturer = teamOptions?.lecturers.find(item => item.id === Number(row.id));
      return { ...lecturer, program: lecturer?.studyProgram, title: `Anggota Pelaksana ${memberNumbers[index] ?? index + 1}` };
    }),
  ];
  const signers = [
    { caption: "Menyetujui,", title: officials?.kaprodi?.signatureTitle || "Ketua Program Studi", person: officials?.kaprodi },
    { caption: "", title: "Ketua Pelaksana", person: chair },
    { caption: "Mengetahui,", title: officials?.dekan?.signatureTitle || deanTitle, person: officials?.dekan },
    { caption: "Disahkan,", title: officials?.ketuaLppm?.signatureTitle || "Kepala LPPM", person: officials?.ketuaLppm },
  ];

  const partnerSigner = {
    caption: "Menyetujui,", title: draft.data.partner ? `Mitra · ${draft.data.partner}` : "Mitra",
    person: { name: draft.data.partnerRepresentative, nuptk: draft.data.partnerIdentifier },
  };
  const documentSigners = sister ? [
    signers[2], { ...signers[0], caption: "" }, partnerSigner, signers[3],
  ] : signers;

  return <section className="proposal-print-page-start mt-5 space-y-4">
    <h2 className="text-center font-bold uppercase leading-snug">
      Halaman Pengesahan {sister ? <><br />Proposal Program Sister School</> : <>{report ? "Laporan Akhir" : "Proposal Akhir"}<br />Pengabdian kepada Masyarakat</>}
    </h2>
    <table className="w-full border-collapse text-sm">
      <colgroup><col className="w-1/3" /><col className="w-4" /><col /></colgroup>
      <tbody>
        <tr><th scope="row" className="text-left align-top">{sister ? "Judul Program" : "Judul Pengabdian"}</th><td className="align-top">:</td><td>{draft.title.trim() || "—"}</td></tr>
        {sister && <tr><th scope="row" className="text-left align-top">Dana yang diajukan</th><td>:</td>
          <td>{/^\d+$/.test(draft.data.budget) ? budgetFormat.format(BigInt(draft.data.budget)) : "—"}</td></tr>}
        {people.map(person => <Fragment key={person.title}>
          <tr><th colSpan={3} className="pt-1.5 text-left">{person.title}</th></tr>
          {[
            ["Nama", person.name], [sister ? "NIDN" : "NUPTK", sister ? person.code : person.nuptk], ["Program Studi", person.program],
            ["Nomor HP", person.phone], ["Email", person.email],
          ].map(([label, value]) => <tr key={label}>
            <th scope="row" className="pl-3 text-left align-top font-normal">{label}</th>
            <td className="align-top">:</td><td className="wrap-anywhere">{value || "—"}</td>
          </tr>)}
        </Fragment>)}
        {sister && <>
          <tr><th scope="row" className="text-left align-top">Jumlah mahasiswa yang dilibatkan</th><td>:</td><td>{draft.data.students?.filter(row => Number(row.id) > 0).length ?? 0} orang</td></tr>
          <tr><th scope="row" className="text-left align-top">Luaran yang dijanjikan</th><td>:</td><td className="whitespace-pre-wrap wrap-anywhere">{draft.data.outcome || "—"}</td></tr>
        </>}
      </tbody>
    </table>
    <div className="proposal-print-signatures text-sm">
      <p className="mb-2 text-right">Sidoarjo, {approvalDate.format(new Date())}</p>
      <div className="grid grid-cols-2 gap-x-8 gap-y-3">
        {documentSigners.map(({ caption, title, person }) => <div key={caption}>
          <p>{caption || "\u00a0"}</p>
          <p>{title}</p>
          <div className="mt-8">
            <p className="font-semibold">{person?.name || "………………………………"}</p>
            <p className="border-t border-dotted border-black pt-1">{person === partnerSigner.person ? "NIP/NIK/NUPTK." : "NUPTK."} {person?.nuptk || ""}</p>
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}
