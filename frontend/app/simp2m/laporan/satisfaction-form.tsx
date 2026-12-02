const statements = [
  "Mitra mendapatkan manfaat atas terselenggaranya kegiatan pengabdian kepada masyarakat oleh Universitas Anwar Medika.",
  "Program kerja yang dilaksanakan sesuai dengan kebutuhan atau permasalahan mitra.",
  "Program kerja yang dilaksanakan sesuai dengan harapan mitra.",
  "Cara penyampaian materi program kerja mudah dipahami oleh mitra.",
  "Mitra berminat untuk mendapatkan kegiatan pengabdian kepada masyarakat sesuai dengan kebutuhan mitra.",
  "Setiap keluhan atau pertanyaan ditindaklanjuti oleh pelaksana program pengabdian kepada masyarakat.",
  "Kegiatan pengabdian kepada masyarakat dapat meningkatkan pengetahuan, kesejahteraan, dan perubahan perilaku pada masyarakat.",
  "Mitra mendapatkan kepuasan terhadap kegiatan pengabdian kepada masyarakat.",
  "Mitra berkenan menjalin kerjasama yang berkelanjutan dengan Universitas Anwar Medika.",
];
const ratings = [1, 2, 3, 4];

export type SatisfactionSignature = {
  city?: string;
  date?: string;
  position?: string;
  name?: string;
};

export function CommunitySatisfactionForm({
  institutionName,
  signature,
}: {
  institutionName: string;
  signature?: SatisfactionSignature;
}) {
  const cityText = signature?.city?.trim() || "[Kota]";
  const dateText = signature?.date?.trim() || "[Tanggal-Bulan-Tahun]";
  const positionText = signature?.position?.trim();
  const nameText = signature?.name?.trim() || "[Nama Responden]";
  const identityRows: [string, string | undefined][] = [
    ["Nama", signature?.name?.trim()],
    ["Jabatan", signature?.position?.trim()],
    ["Lokasi Pengabdian", undefined],
    ["No. HP / WA", undefined],
  ];

  return <section className="space-y-2 text-xs">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/images/pkm-letterhead.jpg" width={1674} height={307} alt="Kop surat Universitas Anwar Medika" className="h-auto w-full" />
    <h2 className="text-center font-bold uppercase">
      Instrumen Kepuasan Kegiatan Pengabdian kepada Masyarakat<br />{institutionName || "Universitas Anwar Medika"}
    </h2>
    <div>
      <h3 className="font-bold">Identitas Responden</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {identityRows.map(([label, value]) => <div className="contents" key={label}>
          <dt>{label}</dt><dd className="border-b border-dotted border-black px-1">{value || ""}</dd>
        </div>)}
      </dl>
    </div>
    <div className="space-y-1">
      <h3 className="font-bold">Petunjuk Umum</h3>
      <p>Beri tanda silang (X) pada satu pilihan sesuai pengalaman dan penilaian Anda.</p>
      <p>1 = Kurang Baik / Kurang Memuaskan, 2 = Cukup Baik / Cukup Memuaskan, 3 = Baik / Memuaskan, 4 = Sangat Baik / Sangat Memuaskan.</p>
    </div>
    <table className="w-full table-fixed border-collapse border border-black text-xs">
      <colgroup><col className="w-[7%]" /><col className="w-[65%]" />{ratings.map(rating => <col key={rating} className="w-[7%]" />)}</colgroup>
      <thead>
        <tr><th rowSpan={2} scope="col" className="border border-black p-1">No.</th><th rowSpan={2} scope="col" className="border border-black p-1">Pernyataan</th>
          <th colSpan={4} scope="colgroup" className="border border-black p-1">Pilihan Jawaban</th></tr>
        <tr>{ratings.map(rating => <th key={rating} scope="col" className="border border-black p-1">{rating}</th>)}</tr>
      </thead>
      <tbody>{statements.map((statement, index) => <tr key={statement}>
        <td className="border border-black p-1 text-center">{index + 1}</td><td className="border border-black p-1">{statement}</td>
        {ratings.map(rating => <td key={rating} className="border border-black p-1" />)}
      </tr>)}</tbody>
    </table>
    <div>
      <h3 className="font-semibold">Saran perbaikan kegiatan</h3>
      <div className="h-5 border-b border-dotted border-black" /><div className="h-5 border-b border-dotted border-black" />
    </div>
    <div className="proposal-print-signatures ml-auto w-fit text-center">
      <p>{cityText}, {dateText}</p><p>Mengetahui,</p><p>{positionText ? `Jabatan: ${positionText}` : "Jabatan: ……………………"}</p><p className="mt-6 font-medium">{nameText}</p>
    </div>
  </section>;
}
