import { BrandCredit } from "@/components/layout/footer";
import { getSiteBranding } from "@/lib/site-branding";
import { cookies } from "next/headers";
import { canReadRecap, getWorkspaceSession } from "./session";
import { WorkspaceShell } from "./workspace-shell";
import { PALETTES, type Palette } from "./workspace-palettes";
import { WorkspacePreferences } from "./workspace-preferences";
import "./workspace.css";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const [{ user, institutions }, branding] = await Promise.all([getWorkspaceSession(), getSiteBranding()]);
  const preferences = await cookies();
  const theme = preferences.get("simp2m_theme")?.value;
  const iconColor = preferences.get("simp2m_icon_color")?.value;
  const paletteCookie = preferences.get("simp2m_palette")?.value as Palette | undefined;
  const validPalette = PALETTES.some(p => p.id === paletteCookie) ? paletteCookie : "slate";
  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" }).format(new Date());
  return (
    <WorkspacePreferences
      initialTheme={theme === "light" || theme === "system" ? theme : "dark"}
      initialCollapsed={preferences.get("simp2m_sidebar")?.value === "collapsed"}
      initialIconColor={iconColor ? `#${iconColor}` : undefined}
      initialPalette={validPalette}
    >
      <WorkspaceShell
        branding={branding}
        name={user?.name}
        institution={user?.institution}
        system={user?.role === "superadmin"}
        canAccess={institutions.some(item => item.canRead) || user?.role === "superadmin"}
        canAudit={institutions.some(item => item.canAudit) || user?.role === "superadmin"}
        canMaster={user?.canMaster ?? false}
        canGrant={user?.canGrant ?? false}
        canResearch={Boolean(user?.canResearch || institutions.some(item => item.active && item.canVerify))}
        canCommunity={user?.canCommunity ?? false}
        canDocuments={user?.canDocuments ?? false}
        canReports={user?.canReports ?? false}
        canRecap={institutions.some(canReadRecap)}
        canSelection={user?.canSelection ?? false}
        canContracts={institutions.some(item => item.active && item.canContracts)}
        canMonev={institutions.some(item => item.active && item.canMonev)}
        date={date}
        footer={<BrandCredit />}
      >
        {user ? children : <p role="alert" className="rounded-xl border border-border bg-card p-5 text-destructive">Layanan akun belum dapat dihubungi. Muat ulang halaman untuk mencoba lagi.</p>}
      </WorkspaceShell>
    </WorkspacePreferences>
  );
}
