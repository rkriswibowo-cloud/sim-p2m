import { getWorkspaceSession } from "../session";
import { ResearchTabs } from "../penelitian/tabs";
import { CommunityActivityPanel } from "./activity";
import { PartnerStatementPanel } from "./partner-statement";
import { CommunityPanel } from "./view";

export default async function CommunityPage({ searchParams }: PageProps<"/simp2m/pengabdian">) {
  const { user, institutions } = await getWorkspaceSession();
  if (!user?.canCommunity) return <p role="alert" className="text-sm text-destructive">Akun ini belum punya izin Pengabdian kepada Masyarakat.</p>;
  const { tab } = await searchParams;
  const active = tab === "catatan-harian" || tab === "laporan-akhir" || tab === "surat-mitra" ? tab : "usulan";
  const availableInstitutions = institutions.filter(item => item.active && item.canCommunity);
  return <section className="space-y-4">
    <h1 className="text-2xl font-semibold tracking-tight">Pengabdian kepada Masyarakat</h1>
    <ResearchTabs active={active} community />
    {active === "usulan" ? <CommunityPanel institutions={availableInstitutions} /> :
      active === "surat-mitra" ? <PartnerStatementPanel institutions={availableInstitutions} /> :
      <CommunityActivityPanel institutions={availableInstitutions} kind={active === "catatan-harian" ? "journal" : "final"} />}
  </section>;
}
