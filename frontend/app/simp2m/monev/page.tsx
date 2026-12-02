import { getWorkspaceSession } from "../session";
import { MonevPanel } from "./view";

export default async function MonevPage() {
  const { institutions } = await getWorkspaceSession();
  if (!institutions.some(item => item.active && item.canMonev)) {
    return <p role="status" className="text-sm text-muted-foreground">Akses Monitoring & Luaran belum tersedia untuk akun Anda.</p>;
  }
  return <MonevPanel />;
}
