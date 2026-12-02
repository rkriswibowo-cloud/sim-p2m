"use client";

import type { ReactNode } from "react";
import { proposalGuidance, sisterGuidance } from "./proposal-guidance";
import { CommunityApprovalPage } from "./approval-page";
import { PrintPreviewDialog } from "../penelitian/print-preview-dialog";
import { budgetFormat, budgetGroups, costTotal, totalCosts } from "./proposal-data";
import type { Draft, TeamOptions } from "./proposal-data";
import { Annex, CommunityDocumentHeading, CommunityPrintCover, CommunitySchedule, Narrative, ProposalSection, Response } from "./print-template";

function PrintTable({ columns, rows, widths }: { columns: string[]; rows: ReactNode[][]; widths?: string[] }) {
  if (!rows.length) return <p>—</p>;
  return <table className="w-full table-fixed border-collapse border border-black text-xs">
    {widths && <colgroup>{widths.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>}
    <thead><tr>{columns.map(column =>
      <th key={column} scope="col" className="border border-black p-1 text-left">{column}</th>,
    )}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>
      {row.map((value, col) => <td key={col} className="wrap-anywhere border border-black p-1 align-top">{value ?? ""}</td>)}
    </tr>)}</tbody>
  </table>;
}

export function CommunityPrintPreview({ draft, institutionName, teamOptions, onClose }: {
  draft: Draft;
  institutionName: string;
  teamOptions?: TeamOptions;
  onClose: () => void;
}) {
  const data = draft.data;
  const sister = draft.communityTemplate === "sister_school";
  const heading = "PROPOSAL PROGRAM SISTER SCHOOL";
  const costs = data.costs ?? [];
  const budget = data.costs ? totalCosts(costs) : BigInt(/^\d+$/.test(data.budget) ? data.budget : "0");
  const members = (data.members ?? []).filter(row => Number(row.id) > 0);
  const students = (data.students ?? []).filter(row => Number(row.id) > 0);
  const budgetRows = budgetGroups.map((group, index) => [
    index + 1, `${group.label} (${group.share}%)`,
    data.costs == null || !costs.length ? "" : budgetFormat.format(totalCosts(costs.filter(row => row.category === group.key))),
  ]);

  return <PrintPreviewDialog title="Pratinjau Cetak / PDF Usulan Pengabdian" onClose={onClose}>
    <CommunityPrintCover draft={draft} institutionName={institutionName} teamOptions={teamOptions} heading={sister ? heading : "PROPOSAL PENGABDIAN MASYARAKAT"} />
    <CommunityApprovalPage draft={draft} teamOptions={teamOptions} />
    <article className={`proposal-print-page-start community-proposal-body${sister ? " community-sister-school" : ""}`}>
      <CommunityDocumentHeading draft={draft} institutionName={institutionName} heading={sister ? heading : "PROPOSAL"} />
      <div className="proposal-boxed-container community-proposal-sections">
        <ProposalSection title="A. Pendahuluan" guidance={sister ? sisterGuidance.introduction : proposalGuidance.introduction}>
          <Response>
            {(data.partner || data.location || data.audience) && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {([["Mitra", data.partner], ["Lokasi kegiatan", data.location], ["Kelompok sasaran", data.audience]] as const)
                .filter(([, value]) => value?.trim()).map(([label, value]) => <div className="contents" key={label}>
                  <dt className="font-semibold">{label}</dt><dd className="wrap-anywhere">{value}</dd>
                </div>)}
            </dl>}
            <Narrative value={data.introduction} />
          </Response>
        </ProposalSection>
        <ProposalSection title="B. Permasalahan dan Solusi">
          <h3 className="community-proposal-subtitle">1. Permasalahan Prioritas</h3>
          <div className="community-proposal-guidance">{sister ? sisterGuidance.priorities : proposalGuidance.priorities}</div>
          <Response><Narrative value={data.need} lines={6} /></Response>
          <h3 className="community-proposal-subtitle">2. Solusi</h3>
          <div className="community-proposal-guidance">{sister ? sisterGuidance.solution : proposalGuidance.solution}</div>
          <Response>
            <Narrative value={data.solution} />
            {!!data.targets?.length && <PrintTable widths={["8%", "32%", "30%", "30%"]} columns={["No.", "Solusi", "Target luaran", "Indikator capaian"]}
              rows={data.targets.map((row, index) => [index + 1, row.solution, row.output, row.indicator])} />}
          </Response>
        </ProposalSection>
        <ProposalSection title="C. Metode" guidance={sister ? sisterGuidance.method : proposalGuidance.method}>
          <Response>
            <Narrative value={data.plan} />
            {!!members.length && <div className="space-y-1">
              <h3 className="font-semibold">Peran anggota pelaksana</h3>
              <PrintTable columns={["Nama dosen", "Keahlian", "Jam per minggu", "Tugas"]} rows={members.map(member => [
                teamOptions?.lecturers.find(choice => choice.id === Number(member.id))?.name ?? `Dosen #${member.id}`,
                member.expertise, member.hours, member.task,
              ])} />
            </div>}
            {!!students.length && <div className="space-y-1">
              <h3 className="font-semibold">Penugasan mahasiswa</h3>
              <PrintTable columns={["Nama mahasiswa", "Program studi", "Bentuk keterlibatan"]} rows={students.map(student => {
                const choice = teamOptions?.students.find(item => item.id === Number(student.id));
                return [choice?.name ?? `Mahasiswa #${student.id}`, choice?.program || student.program, student.activity];
              })} />
            </div>}
            {data.team && <Narrative value={data.team} />}
          </Response>
        </ProposalSection>
        <ProposalSection title="D. Gambaran IPTEKS" guidance={proposalGuidance.technology}>
          <Response><Narrative value={data.technology} /></Response>
        </ProposalSection>
        <ProposalSection title="E. Anggaran Biaya">
          <Response><p>Rinci dan jelaskan justifikasi anggaran. Anggaran biaya tidak boleh mencakup honor pelaksana kegiatan.</p></Response>
          <Response>
            <PrintTable widths={["9%", "45%", "46%"]} columns={["No.", "Jenis Pengeluaran", "Biaya yang diusulkan (Rp)"]}
              rows={[...budgetRows, ["", <strong key="total" className="block text-right">TOTAL</strong>, costs.length || budget > BigInt(0) ? budgetFormat.format(budget) : ""]]} />
          </Response>
        </ProposalSection>
        <ProposalSection title={sister ? "J. Jadwal Pelaksanaan" : "F. Jadwal Pelaksanaan"}>
          <Response>
            <CommunitySchedule data={data} weekly={sister} />
          </Response>
        </ProposalSection>
        {!sister && <ProposalSection title="G. Produk/Luaran yang Akan Dihasilkan" guidance={proposalGuidance.outputs}>
          <Response>
            <Narrative value={data.outcome} />
            {data.indicator && <><h3 className="font-semibold">Indikator keberhasilan</h3><Narrative value={data.indicator} /></>}
          </Response>
        </ProposalSection>}
        <ProposalSection title={sister ? "F. Daftar Pustaka" : "H. Daftar Pustaka"} guidance={sister ? sisterGuidance.references : proposalGuidance.references}>
          <Response><Narrative value={data.references} /></Response>
        </ProposalSection>
        <ProposalSection title="LAMPIRAN">
          {sister ? <>
            <Annex title="Lampiran 1. Justifikasi Anggaran Program">
              {[0, 2, 1, 3].map((groupIndex, index) => {
                const group = budgetGroups[groupIndex];
                const rows = costs.filter(row => row.category === group.key);
                return <div className="my-2 space-y-1" key={group.key}>
                  <h4 className="font-semibold">{["I. Pembelian Bahan Habis Pakai", "II. Peralatan Penunjang", "III. Penggandaan", "IV. Lain-lain"][index]}</h4>
                  <PrintTable columns={["No.", "Material", "Justifikasi", "Kuantitas", "Harga Satuan (Rp)", "Biaya (Rp)"]}
                    rows={[...rows.map((row, i) => [i + 1, row.item, row.reason, row.quantity, /^\d+$/.test(row.price) ? budgetFormat.format(BigInt(row.price)) : "—", budgetFormat.format(costTotal(row))]),
                      ["", "Subtotal", "", "", "", budgetFormat.format(totalCosts(rows))]]} />
                </div>;
              })}
              <p className="text-right font-bold">Total anggaran kegiatan {budgetFormat.format(budget)}</p>
            </Annex>
            <Annex title="Lampiran 2. Susunan Organisasi Tim Pelaksana dan Pembagian Tugas">
              <PrintTable columns={["No.", "Nama", "Program Studi", "Bidang Keahlian", "Peran", "Alokasi Waktu (jam/minggu)"]}
                rows={[[1, teamOptions?.chair.name, teamOptions?.chair.program, data.chairExpertise, "Koordinator kegiatan", data.chairHours],
                  ...members.map((member, index) => {
                    const lecturer = teamOptions?.lecturers.find(choice => choice.id === Number(member.id));
                    return [index + 2, lecturer?.name, lecturer?.studyProgram, member.expertise, member.task, member.hours];
                  })]} />
            </Annex>
          </> : <>
          <Annex title="L.1 Laporan Penggunaan Dana Pengabdian kepada Masyarakat">
            <PrintTable widths={["8%", "22%", "25%", "12%", "15%", "18%"]} columns={["No.", "Kebutuhan", "Justifikasi Anggaran", "Jumlah", "Harga", "Total Harga"]}
              rows={costs.length
                ? costs.map((row, index) => [index + 1, row.item, row.reason, row.quantity, /^\d+$/.test(row.price) ? budgetFormat.format(BigInt(row.price)) : "—", budgetFormat.format(costTotal(row))])
                : Array.from({ length: 3 }, () => Array<string>(6).fill(""))} />
          </Annex>
          <Annex title="L.2 Peta Lokasi" guidance={data.locationMap?.trim() ? undefined : "Cantumkan peta lokasi pengabdian."}>
            {data.locationMap?.trim() && <Narrative value={data.locationMap} />}
          </Annex>
          <Annex title="L.3 Surat Perizinan Pemerintah Desa Lokasi Pengabdian Masyarakat" guidance="Lampirkan surat perizinan dari pemerintah desa jika tersedia." />
          <Annex title="L.4 Dokumentasi Kegiatan Pengabdian Masyarakat" guidance="Cantumkan dokumentasi kegiatan pengabdian yang telah dilakukan." />
          <Annex title="L.5 Kepuasan Mitra terhadap Kegiatan Pengabdian kepada Masyarakat" guidance="Lampirkan instrumen kepuasan yang telah diisi. Formulir dapat dicetak melalui menu Laporan Akhir." />
          </>}
        </ProposalSection>
      </div>
    </article>
  </PrintPreviewDialog>;
}
