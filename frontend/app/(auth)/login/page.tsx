import { getSiteBranding } from "@/lib/site-branding";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LoginForm } from "./view";

export const metadata: Metadata = {
  title: "Masuk",
  robots: { index: false, follow: false },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [query, branding] = await Promise.all([searchParams, getSiteBranding()]);
  const renew = query.renew === "1" && (await cookies()).has("simp2m_refresh");
  return <LoginForm renew={renew} branding={branding} />;
}
