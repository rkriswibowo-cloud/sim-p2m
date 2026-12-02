import type { Choice, ProposalData } from "../penelitian/proposal-fields";

export type CommunityTemplate = "general" | "sister_school";
export type Schedule = { activity: string; from: number; to: number };
type Cost = { category: string; item: string; reason: string; quantity: number; price: string };
type Target = { solution: string; output: string; indicator: string };
export type PartnerStatement = {
  name: string; institution: string; position: string; address: string; phone: string;
  studyProgram: string; supportForm: string; inKind: string; inCash: string; city: string; date: string;
};
export type DraftData = { partner: string; partnerStatement?: PartnerStatement; partnerRepresentative?: string; partnerIdentifier?: string; chairExpertise?: string; chairHours?: number; location: string; need: string; plan: string; outcome: string; budget: string; audience?: string; indicator?: string; startsOn?: string; endsOn?: string;
  introduction?: string; solution?: string; technology?: string; references?: string; schedule?: Schedule[] | null;
  costs?: Cost[] | null; targets?: Target[] | null; team?: string; locationMap?: string;
  members?: ProposalData["team"] | null; students?: ProposalData["students"] | null };
export type Draft = { id: number; title: string; revision: number; data: DraftData; updatedAt: string;
  communityTemplate?: CommunityTemplate; grantVersionId?: number | null; scheme?: string; period?: string; grantBudget?: string; proposalYear?: number; submittedAt?: string | null; allowJournal?: boolean; allowFinal?: boolean; selectionStatus?: string; selectionNote?: string; fundingDecision?: string; approvedBudget?: string; fundingRequired?: boolean; fundingNote?: string };
type Contact = { nuptk?: string; phone?: string; email?: string };
export type CommunityLecturer = Choice & Contact & { code?: string; studyProgram?: string };
type Official = { name: string; nuptk?: string; signatureTitle?: string };
export type TeamOptions = {
  chair: Choice & Contact & { faculty?: string; code?: string };
  lecturers: CommunityLecturer[];
  students: Choice[];
  officials?: { kaprodi?: Official; dekan?: Official; ketuaLppm?: Official };
};

export const budgetFormat = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export const budgetGroups = [
  { key: "materials", label: "Bahan Habis Pakai", share: 40 },
  { key: "copies", label: "Penggandaan", share: 10 },
  { key: "support", label: "Penunjang", share: 30 },
  { key: "other", label: "Lain-Lain", share: 20 },
];
export function costTotal(row: Cost) {
  return BigInt(/^[0-9]+$/.test(row.price) ? row.price : "0") * BigInt(Number.isSafeInteger(row.quantity) && row.quantity > 0 ? row.quantity : 0);
}
export function totalCosts(rows: Cost[]) {
  return rows.reduce((total, row) => total + costTotal(row), BigInt(0));
}

export async function requestCommunity<T>(path: string, signal?: AbortSignal, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, { signal, method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 401) window.location.replace("/login?renew=1");
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(result?.message ?? (response.status === 403 ? "Akun belum punya izin untuk tindakan ini." : "Layanan draf belum dapat memproses permintaan."));
  }
  return response.json() as Promise<T>;
}
