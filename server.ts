import http from "http";
import next from "next";
import { loadEnvConfig } from "@next/env";
import { Server as SocketIOServer } from "socket.io";

loadEnvConfig(process.cwd());
import { setIO } from "./src/lib/socket-server";
import {
  advanceToNextGraduate,
  clearStage,
  getCeremonySnapshot,
  moveInQueue,
  promoteGraduateToStage,
  removeFromQueue,
  replayCurrentStageAudio,
  resetAllStatuses,
  resetGraduateStatus,
  scanGraduateByCode,
  updateCeremonySettings,
} from "./src/lib/ceremony-service";
import type { ScanResponse } from "./src/types/ceremony";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function bootstrap() {
  await app.prepare();

  const httpServer = http.createServer((req, res) => {
    handle(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  setIO(io);

  io.on("connection", async (socket) => {
    try {
      const snapshot = await getCeremonySnapshot();
      socket.emit("ceremony:update", snapshot);
    } catch (err) {
      console.error("[Socket.io] Failed to send initial snapshot:", err);
    }

    socket.on("ceremony:requestSync", async () => {
      try {
        const snapshot = await getCeremonySnapshot();
        socket.emit("ceremony:update", snapshot);
      } catch (err) {
        console.error("[Socket.io] Sync failed:", err);
      }
    });

    socket.on(
      "scan:submit",
      async (
        payload: { code: string },
        ack?: (res: ScanResponse) => void
      ) => {
        try {
          const result = await scanGraduateByCode(payload?.code ?? "");
          if (typeof ack === "function") {
            ack(result);
          }
        } catch (err) {
          console.error("[Socket.io] scan:submit error:", err);
          if (typeof ack === "function") {
            ack({
              ok: false,
              code: "ERROR",
              message: "Unexpected error while processing scan.",
            });
          }
        }
      }
    );

    socket.on(
      "admin:next",
      async (ack?: (res: { ok: boolean; error?: string; announced?: unknown }) => void) => {
        try {
          const result = await advanceToNextGraduate();
          ack?.({ ok: true, announced: result.announced });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:promote",
      async (
        payload: { graduateId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          if (!payload?.graduateId) {
            ack?.({ ok: false, error: "graduateId is required." });
            return;
          }
          await promoteGraduateToStage(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:clearStage",
      async (
        payload?: { destination?: "COMPLETED" | "REGISTERED" },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await clearStage(payload?.destination ?? "COMPLETED");
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:replayAudio",
      async (ack?: (res: { ok: boolean; error?: string }) => void) => {
        try {
          const result = await replayCurrentStageAudio();
          if (!result.ok) {
            ack?.({ ok: false, error: result.error });
            return;
          }
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:moveQueue",
      async (
        payload: { graduateId?: string; direction?: "up" | "down" },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          if (!payload?.graduateId || !payload?.direction) {
            ack?.({ ok: false, error: "graduateId and direction are required." });
            return;
          }
          await moveInQueue(payload.graduateId, payload.direction);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:removeFromQueue",
      async (
        payload: { graduateId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          if (!payload?.graduateId) {
            ack?.({ ok: false, error: "graduateId is required." });
            return;
          }
          await removeFromQueue(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:enqueue",
      async (
        payload: { qrCode?: string },
        ack?: (res: ScanResponse) => void
      ) => {
        try {
          const result = await scanGraduateByCode(payload?.qrCode ?? "");
          ack?.(result);
        } catch (err) {
          ack?.({
            ok: false,
            code: "ERROR",
            message: err instanceof Error ? err.message : "Failed to enqueue graduate.",
          });
        }
      }
    );

    socket.on(
      "admin:resetGraduate",
      async (
        payload: { graduateId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          if (!payload?.graduateId) {
            ack?.({ ok: false, error: "graduateId is required." });
            return;
          }
          await resetGraduateStatus(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:resetAll",
      async (ack?: (res: { ok: boolean; error?: string }) => void) => {
        try {
          await resetAllStatuses();
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );

    socket.on(
      "admin:updateSettings",
      async (
        payload: {
          institutionName?: string;
          ceremonyTitle?: string;
          isPaused?: boolean;
        },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await updateCeremonySettings(payload ?? {});
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    );
  });

  httpServer.listen(port, hostname, () => {
    const displayHost = hostname === "0.0.0.0" ? "localhost" : hostname;
    console.log(
      `\n  GradScan ready on http://${displayHost}:${port} (${dev ? "development" : "production"})\n` +
        `  - Admin Console: http://${displayHost}:${port}/admin\n` +
        `  - QR Scanner:    http://${displayHost}:${port}/scan\n` +
        `  - Stage Display: http://${displayHost}:${port}/stage\n`
    );
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start GradScan server:", err);
  process.exit(1);
});
