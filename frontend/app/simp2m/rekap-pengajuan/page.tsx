import { canReadRecap, getWorkspaceSession } from "../session";
import { RecapPanel } from "./view";

export const metadata = { title: "Rekap Pengajuan" };

export default async function RecapPage() {
  const { institutions } = await getWorkspaceSession();
  const available = institutions.filter(canReadRecap);
  if (!available.length) return <p role="alert">Akun ini belum punya akses rekap pengajuan institusi.</p>;
  return <RecapPanel institutions={available} />;
}
