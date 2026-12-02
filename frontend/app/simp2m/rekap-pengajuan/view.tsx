"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ReportSummary, type RecapProgram } from "./summary";

const tabs = [["research", "Penelitian"], ["community", "Pengabdian"]] as const;

export function RecapPanel({ institutions }: { institutions: { id: number; name: string }[] }) {
  const [tenant, setTenant] = useState(institutions[0].id);
  const [program, setProgram] = useState<RecapProgram>("research");
  return <section className="space-y-4">
    <h1 className="text-2xl font-semibold tracking-tight">Rekap Pengajuan</h1>
    {institutions.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">
      Institusi
      <select value={tenant} onChange={event => setTenant(Number(event.target.value))}>
        {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    <nav aria-label="Program rekap pengajuan" className="flex flex-wrap gap-2">
      {tabs.map(([key, label]) => <Button key={key} type="button" variant={program === key ? "default" : "outline"}
        aria-pressed={program === key} onClick={() => setProgram(key)}>{label}</Button>)}
    </nav>
    <ReportSummary key={`${tenant}:${program}`} endpoint={`/api/v1/iam/institutions/${tenant}/reports`} program={program} />
  </section>;
}
