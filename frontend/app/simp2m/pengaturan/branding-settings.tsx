"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { SiteBranding } from "@/lib/site-branding";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function BrandingSettings({ branding }: { branding: SiteBranding }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    for (const field of ["logo", "favicon", "loginBg"]) {
      const file = data.get(field);
      if (file instanceof File && !file.name) data.delete(field);
    }

    setPending(true);
    setSaved(false);
    setError("");
    try {
      const response = await fetch("/api/v1/iam/branding", { method: "PUT", body: data });
      if (response.status === 401 || response.status === 403) {
        setError("Perubahan identitas situs memerlukan sesi Superadmin yang aktif.");
      } else if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.message ?? "Identitas situs gagal disimpan.");
      } else {
        form.reset();
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("Koneksi terputus. Coba simpan kembali.");
    } finally {
      setPending(false);
    }
  }

  return <Card>
    <CardHeader><CardTitle>Identitas situs</CardTitle></CardHeader>
    <CardContent>
      <form key={JSON.stringify(branding)} className="space-y-3" method="post" encType="multipart/form-data" onSubmit={save}>
        <fieldset disabled={pending} className="space-y-3">
          <Input name="systemName" label="Nama sistem" defaultValue={branding.systemName} maxLength={120} required />
          <Input name="websiteName" label="Nama website (judul di browser)" defaultValue={branding.websiteName} maxLength={120} required />
          <p className="text-sm text-muted-foreground">Gunakan PNG atau JPEG hingga 2048 × 2048 piksel.</p>
          {[
            { name: "logo", label: "Logo sistem", limit: "2 MB", url: branding.logoUrl, reset: "resetLogo", resetLabel: "Kembalikan logo bawaan" },
            { name: "favicon", label: "Favicon", limit: "256 KB", url: branding.faviconUrl, reset: "resetFavicon", resetLabel: "Kembalikan favicon bawaan" },
            { name: "loginBg", label: "Background login (Website / Desktop)", limit: "10 MB", url: branding.loginBgUrl ?? null, reset: "resetLoginBg", resetLabel: "Kembalikan background login bawaan" },
          ].map(asset => <div key={asset.name} className="space-y-2">
            <div className="flex items-end gap-3">
              {asset.url && <Image src={asset.url} alt={asset.label + " saat ini"} width={40} height={40} unoptimized className="size-10 shrink-0 rounded border border-border bg-white object-contain p-1" />}
              <div className="min-w-0 flex-1">
                <Input name={asset.name} label={asset.label + " (maks. " + asset.limit + ")"} type="file" accept="image/png,image/jpeg" />
              </div>
            </div>
            {asset.url && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={asset.reset} /> {asset.resetLabel}
            </label>}
          </div>)}
          <Button type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Simpan identitas situs"}</Button>
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {saved && <p role="status" className="text-sm">Identitas situs berhasil disimpan.</p>}
      </form>
    </CardContent>
  </Card>;
}
