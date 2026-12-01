import { CommunityApprovalPage } from "./approval-page";
import { CommunityExpenses, type JournalEntry } from "./expenses";
import { proposalGuidance } from "./proposal-guidance";
import { Annex, CommunityDocumentHeading, CommunityPrintCover, CommunitySchedule, Narrative, ProposalSection, Response } from "./print-template";
import type { Draft, TeamOptions } from "./proposal-data";

export const finalFields = [
  ["introduction", "A. Pendahuluan", 1000],
  ["priorities", "B.1 Permasalahan Prioritas", 500],
  ["solution", "B.2 Solusi", 1500],
  ["execution", "C. Metode", 1500],
  ["technology", "D. Gambaran IPTEKS", 500],
  ["results", "F. Hasil", 500],
  ["conclusion", "G. Kesimpulan", 500],
  ["outputs", "H. Produk/Luaran yang Telah Dihasilkan", undefined],
  ["references", "I. Daftar Pustaka", undefined],
] as const;

export const finalLinks = [
  ["map", "L.2 Peta Lokasi", "Cantumkan tautan peta atau tangkapan layar lokasi kegiatan."],
  ["poster", "L.3 Poster", "Cantumkan tautan poster hasil kegiatan ukuran A2."],
  ["permit", "L.4 Surat Perizinan Pemerintah Desa Lokasi Pengabdian Masyarakat", "Lampirkan surat perizinan desa jika tersedia."],
  ["photos", "L.5 Dokumentasi Kegiatan Pengabdian Masyarakat", "Cantumkan tautan foto atau folder dokumentasi kegiatan."],
  ["satisfaction", "L.6 Kepuasan Mitra terhadap Kegiatan Pengabdian kepada Masyarakat", "Cantumkan tautan instrumen yang sudah diisi. Formulir kosong tersedia di menu Laporan Akhir."],
] as const;

export type FinalData = Partial<Record<(typeof finalFields)[number][0] | (typeof finalLinks)[number][0] | "summary" | "budget", string>>;
export type FinalReport = { revision: number; data: FinalData };

export function populateFinalReport(report: FinalReport, project: Draft): FinalReport {
  const source = project.data;
  const data = report.data;
  return { ...report, data: {
    ...data,
    introduction: data.introduction ?? (data.summary || source.introduction || ""),
    priorities: data.priorities ?? source.need ?? "",
    solution: data.solution ?? source.solution ?? "",
    execution: report.revision ? data.execution : source.plan,
    technology: data.technology ?? source.technology ?? "",
    references: report.revision ? data.references : source.references,
    map: data.map ?? getAttachmentURL(source.locationMap) ?? "",
  } };
}

function getAttachmentURL(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export function CommunityFinalDocument({ project, institutionName, teamOptions, data, journalEndpoint, expenses }: {
  project: Draft; institutionName: string; teamOptions: TeamOptions; data: FinalData; journalEndpoint: string; expenses: JournalEntry[];
}) {
  return <>
    <CommunityPrintCover draft={project} institutionName={institutionName} teamOptions={teamOptions}
      heading={<>LAPORAN AKHIR<br />PENGABDIAN KEPADA MASYARAKAT</>} />
    <CommunityApprovalPage draft={project} teamOptions={teamOptions} report />
    <article className="proposal-print-page-start community-proposal-body">
      <CommunityDocumentHeading draft={project} institutionName={institutionName} heading="LAPORAN AKHIR" />
      <div className="proposal-boxed-container community-proposal-sections">
        <ProposalSection title="A. Pendahuluan" guidance={proposalGuidance.introduction}>
          <Response><Narrative value={data.introduction} /></Response>
        </ProposalSection>
        <ProposalSection title="B. Permasalahan dan Solusi">
          <h3 className="community-proposal-subtitle">1. Permasalahan Prioritas</h3>
          <div className="community-proposal-guidance">{proposalGuidance.priorities}</div>
          <Response><Narrative value={data.priorities} /></Response>
          <h3 className="community-proposal-subtitle">2. Solusi</h3>
          <div className="community-proposal-guidance">{proposalGuidance.solution}</div>
          <Response><Narrative value={data.solution} /></Response>
        </ProposalSection>
        <ProposalSection title="C. Metode" guidance={proposalGuidance.method}>
          <Response><Narrative value={data.execution} /></Response>
        </ProposalSection>
        <ProposalSection title="D. Gambaran IPTEKS" guidance={proposalGuidance.technology}>
          <Response><Narrative value={data.technology} /></Response>
        </ProposalSection>
        <ProposalSection title="E. Jadwal Pelaksanaan">
          <Response><CommunitySchedule data={project.data} /></Response>
        </ProposalSection>
        <ProposalSection title="F. Hasil" guidance={<p>Maksimal <strong>500 kata</strong>. Uraikan hasil tiap solusi, partisipasi mitra, perubahan pengetahuan, keterampilan atau perilaku, serta produk yang dihasilkan. Sertakan indikator dan bukti capaian sebelum dan sesudah kegiatan jika tersedia.</p>}>
          <Response><Narrative value={data.results} /></Response>
        </ProposalSection>
        <ProposalSection title="G. Kesimpulan" guidance={<p>Maksimal <strong>500 kata</strong>. Ringkas capaian, manfaat dan perubahan kondisi mitra, serta rencana pendampingan, kerja sama, dan keberlanjutan program.</p>}>
          <Response><Narrative value={data.conclusion} /></Response>
        </ProposalSection>
        <ProposalSection title="H. Produk/Luaran yang Telah Dihasilkan" guidance={<p>Uraikan luaran yang sudah dihasilkan bagi mitra dan institusi, seperti teknologi tepat guna, publikasi, modul, atau HKI.</p>}>
          <Response><Narrative value={data.outputs} /></Response>
        </ProposalSection>
        <ProposalSection title="I. Daftar Pustaka" guidance={proposalGuidance.references}>
          <Response><Narrative value={data.references} /></Response>
        </ProposalSection>
        <ProposalSection title="LAMPIRAN">
          <Annex title="L.1 Laporan Penggunaan Dana Pengabdian kepada Masyarakat">
            <CommunityExpenses endpoint={journalEndpoint} entries={expenses} printing />
            {data.budget?.trim() && <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{data.budget}</p>}
          </Annex>
          {finalLinks.map(([key, label, guidance]) => {
            const href = getAttachmentURL(data[key]);
            return <Annex key={key} title={label} guidance={href ? undefined : guidance}>
              {href && <a className="wrap-anywhere text-brand underline" href={href}>{data[key]?.trim()}</a>}
            </Annex>;
          })}
        </ProposalSection>
      </div>
    </article>
  </>;
}
