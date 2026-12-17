"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, QrCode, X } from "lucide-react";
import type { CeremonySettingsDTO, GraduateDTO } from "@/types/ceremony";

interface QrCodeModalProps {
  graduate: GraduateDTO;
  ceremony: CeremonySettingsDTO;
  onClose: () => void;
}

export function QrCodeModal({ graduate, ceremony, onClose }: QrCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(graduate.qrCode, {
      width: 512,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error("QR generation failed:", err));

    return () => {
      active = false;
    };
  }, [graduate.qrCode]);

  const slugName = graduate.fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const triggerDownload = (href: string, filename: string) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const downloadRawQr = () => {
    if (!qrDataUrl) return;
    triggerDownload(qrDataUrl, `${graduate.qrCode}-${slugName}-qr.png`);
  };

  const downloadPrintableBadge = async () => {
    if (!qrDataUrl) return;

    const canvas = document.createElement("canvas");
    const width = 800;
    const height = 1040;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // White card background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    // Outer border
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, width - 40, height - 40);

    // Top navy banner
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(20, 20, width - 40, 175);

    // Gold accent line
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(20, 195, width - 40, 8);

    // Institution & Ceremony header
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ceremony.institutionName.toUpperCase(), width / 2, 85);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "20px sans-serif";
    ctx.fillText(ceremony.ceremonyTitle, width / 2, 130);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("GRADUATE STAGE CHECK-IN PASS", width / 2, 168);

    // QR Code image
    const qrImg = new Image();
    await new Promise<void>((resolve, reject) => {
      qrImg.onload = () => resolve();
      qrImg.onerror = () => reject(new Error("Failed to load QR image"));
      qrImg.src = qrDataUrl;
    });

    const qrSize = 440;
    ctx.drawImage(qrImg, (width - qrSize) / 2, 240, qrSize, qrSize);

    // Code pill
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(width / 2 - 170, 700, 340, 48);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 26px monospace";
    ctx.fillText(graduate.qrCode, width / 2, 733);

    // Full Name
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 40px Georgia, serif";
    ctx.fillText(graduate.fullName, width / 2, 825, width - 110);

    // Course
    ctx.fillStyle = "#334155";
    ctx.font = "24px sans-serif";
    ctx.fillText(graduate.course, width / 2, 875, width - 110);

    // Honors badge
    if (graduate.honors) {
      ctx.fillStyle = "#b45309";
      ctx.font = "bold 24px Georgia, serif";
      ctx.fillText(`★  ${graduate.honors.toUpperCase()}  ★`, width / 2, 932, width - 110);
    }

    // Footer instruction
    ctx.fillStyle = "#64748b";
    ctx.font = "16px sans-serif";
    ctx.fillText(
      "Present this QR pass to the stage usher before walking.",
      width / 2,
      988
    );

    const badgeUrl = canvas.toDataURL("image/png");
    triggerDownload(badgeUrl, `${graduate.qrCode}-${slugName}-badge.png`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <QrCode className="h-5 w-5 text-amber-600" />
            Printable Graduate QR Pass
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Badge Preview */}
        <div className="printable-qr-area p-6">
          <div className="qr-print-card mx-auto max-w-sm overflow-hidden rounded-2xl border-2 border-slate-200 bg-white text-center shadow-sm">
            <div className="border-b-4 border-amber-500 bg-slate-900 px-5 py-4 text-white">
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
                {ceremony.institutionName}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {ceremony.ceremonyTitle}
              </p>
            </div>

            <div className="flex flex-col items-center px-6 py-6">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${graduate.fullName}`}
                  className="h-56 w-56 rounded-lg border border-slate-100"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
                  Generating QR...
                </div>
              )}

              <span className="mt-3 rounded-md bg-slate-100 px-3 py-1 font-mono text-sm font-bold tracking-wider text-slate-800">
                {graduate.qrCode}
              </span>

              <h3 className="mt-4 font-serif text-xl font-bold text-slate-900">
                {graduate.fullName}
              </h3>
              <p className="mt-1 text-sm text-slate-600">{graduate.course}</p>

              {graduate.honors && (
                <span className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                  {graduate.honors}
                </span>
              )}

              <p className="mt-4 text-[11px] text-slate-400">
                Present this pass to the stage usher prior to lining up.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={downloadRawQr}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            QR Only
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={downloadPrintableBadge}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xs hover:bg-amber-400 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Download Badge PNG
            </button>
            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
