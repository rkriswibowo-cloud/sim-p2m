import { cache } from "react";

export interface SiteBranding {
  systemName: string;
  websiteName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  loginBgUrl?: string | null;
}

const defaults: SiteBranding = {
  systemName: "SIM-P2M",
  websiteName: "SIM-P2M | Universitas Anwar Medika",
  logoUrl: null,
  faviconUrl: null,
  loginBgUrl: null,
};

export const getSiteBranding = cache(async (): Promise<SiteBranding> => {
  const origin = process.env.SIMP2M_API_ORIGIN ?? "http://127.0.0.1:8080";
  try {
    const response = await fetch(new URL("/api/v1/branding", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) return await response.json() as SiteBranding;
  } catch {
    // Keep public and workspace pages available during backend outages.
  }
  return defaults;
});
