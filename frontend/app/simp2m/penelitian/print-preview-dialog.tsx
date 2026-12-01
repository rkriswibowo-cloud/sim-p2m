"use client";

import { Button } from "@/components/ui/button";
import { Printer, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./proposal-print.css";

export function PrintPreviewDialog({ title, children, onClose }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const printDocument = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.querySelector<HTMLButtonElement>("[data-preview-close]")?.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus(); };
  }, []);

  async function printNow() {
    const container = printDocument.current;
    if (!container) return;
    await Promise.allSettled(Array.from(container.querySelectorAll("img"), image => image.decode()));
    if (container.isConnected) window.print();
  }

  return createPortal(
    <div ref={dialog} className="proposal-print-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog" aria-modal="true" aria-label={title}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}>
      <div className="proposal-print-frame flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white text-black shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3 print:hidden">
          <div>
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="text-xs text-muted-foreground">Format Tahoma 11pt, spasi 1,15 · Gunakan Simpan sebagai PDF pada dialog cetak browser.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" type="button" onClick={printNow}>
              <Printer size={15} aria-hidden="true" />
              Cetak / Simpan PDF
            </Button>
            <Button data-preview-close="" size="sm" type="button" variant="outline" onClick={onClose} aria-label="Tutup pratinjau">
              <X size={15} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div ref={printDocument} className="proposal-print-document overflow-y-auto p-4 sm:p-8"
          style={{ fontFamily: "Tahoma, Verdana, sans-serif", fontSize: "11pt", lineHeight: 1.15 }}>
          {children}
        </div>
      </div>
    </div>, document.body
  );
}
