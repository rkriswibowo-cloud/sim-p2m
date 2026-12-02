import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Schedule } from "./proposal-data";

export function ScheduleFields({ rows, weekly = false, onChange }: { rows: Schedule[]; weekly?: boolean; onChange: (rows: Schedule[]) => void }) {
  const unit = weekly ? "Minggu" : "Bulan";
  return <div className="space-y-2">
    {rows.map((row, index) => <div key={index} className="grid items-end gap-2 rounded-md border border-border p-2 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
      <Input label={`Kegiatan ${index + 1}`} maxLength={300} required value={row.activity}
        onChange={event => onChange(rows.map((item, i) => i === index ? { ...item, activity: event.target.value } : item))} />
      {(["from", "to"] as const).map(key => <Input label={`${unit} ${key === "from" ? "mulai" : "selesai"}`} key={key}
        type="number" min={key === "to" ? row.from : 1} max={weekly ? 12 : 8} required value={row[key] || ""}
        onChange={event => onChange(rows.map((item, i) => i === index ? { ...item, [key]: Number(event.target.value) } : item))} />)}
      <Button data-action-tone="danger" type="button" variant="ghost" className="text-destructive" onClick={() => onChange(rows.filter((_, i) => i !== index))}
        aria-label={`Hapus kegiatan ${index + 1}`}><Trash2 size={16} aria-hidden="true" /></Button>
    </div>)}
    <Button data-action-tone="positive" type="button" size="sm" variant="outline" disabled={rows.length >= 30}
      onClick={() => onChange([...rows, { activity: "", from: 1, to: 1 }])}><Plus size={16} aria-hidden="true" /> Tambah kegiatan</Button>
  </div>;
}
