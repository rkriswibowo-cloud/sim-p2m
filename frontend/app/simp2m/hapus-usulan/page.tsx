import { getWorkspaceSession } from "../session";
import { SuperadminProposalCleanupPanel } from "./view";

export const metadata = { title: "Hapus Data Usulan (Superadmin)" };

export default async function SuperadminProposalCleanupPage() {
  const { user, institutions } = await getWorkspaceSession();
  if (user?.role !== "superadmin") {
    return <p role="alert" className="text-sm text-destructive">Akses ditolak. Menu ini hanya tersedia untuk Superadmin.</p>;
  }
  const activeInstitutions = institutions.filter(item => item.active);
  if (!activeInstitutions.length) {
    return <p role="status" className="text-sm text-muted-foreground">Belum ada institusi aktif yang tersedia.</p>;
  }
  return <SuperadminProposalCleanupPanel institutions={activeInstitutions} />;
}
