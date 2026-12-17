"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer, X } from "lucide-react";
import type { CeremonySettingsDTO, GraduateDTO } from "@/types/ceremony";

interface PrintAllQrSheetProps {
  graduates: GraduateDTO[];
  ceremony: CeremonySettingsDTO;
  onClose: () => void;
}

export function PrintAllQrSheet({
  graduates,
  ceremony,
  onClose,
}: PrintAllQrSheetProps) {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      graduates.map(async (g) => {
        const url = await QRCode.toDataURL(g.qrCode, {
          width: 320,
          margin: 1,
          errorCorrectionLevel: "M",
        });
        return [g.id, url] as const;
      })
    ).then((entries) => {
      if (active) {
        setQrMap(Object.fromEntries(entries));
      }
    });

    return () => {
      active = false;
    };
  }, [graduates]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const allReady =
    graduates.length > 0 && Object.keys(qrMap).length >= graduates.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Printable QR Badges Sheet ({graduates.length} Graduates)
            </h2>
            <p className="text-xs text-slate-500">
              Formatted for standard A4 / US Letter printing.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!allReady}
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Printer className="h-4 w-4" />
              {allReady ? "Print All Badges" : "Preparing QR Codes..."}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="printable-qr-area flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {graduates.map((grad) => (
              <div
                key={grad.id}
                className="qr-print-card flex flex-col items-center overflow-hidden rounded-xl border border-slate-300 bg-white text-center"
              >
                <div className="w-full border-b-2 border-amber-500 bg-slate-900 px-3 py-2 text-white">
                  <p className="truncate text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    {ceremony.institutionName}
                  </p>
                  <p className="truncate text-[10px] text-slate-300">
                    {ceremony.ceremonyTitle}
                  </p>
                </div>
                <div className="flex flex-col items-center p-4">
                  {qrMap[grad.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrMap[grad.id]}
                      alt={grad.qrCode}
                      className="h-36 w-36"
                    />
                  ) : (
                    <div className="h-36 w-36 animate-pulse rounded bg-slate-100" />
                  )}
                  <p className="mt-2 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                    {grad.qrCode}
                  </p>
                  <p className="mt-2 font-serif text-sm font-bold text-slate-900">
                    {grad.fullName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{grad.course}</p>
                  {grad.honors && (
                    <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-amber-700">
                      {grad.honors}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
