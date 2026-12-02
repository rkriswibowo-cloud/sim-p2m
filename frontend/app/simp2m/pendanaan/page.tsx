import { getWorkspaceSession } from "../session";
import { FundingPanel } from "./view";

export default async function FundingPage() {
  const { institutions } = await getWorkspaceSession();
  if (!institutions.some(item => item.active && item.canContracts)) {
    return <p role="status" className="text-sm text-muted-foreground">Akses Kontrak & Pendanaan belum tersedia untuk akun Anda.</p>;
  }
  return <FundingPanel />;
}
