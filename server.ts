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
      async (ack?: (res: { ok: boolean; error?: string }) => void) => {
        try {
          await advanceToNextGraduate();
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
        }
      }
    );

    socket.on(
      "admin:promote",
      async (
        payload: { graduateId: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await promoteGraduateToStage(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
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
          ack?.({ ok: false, error: String(err) });
        }
      }
    );

    socket.on(
      "admin:replayAudio",
      async (ack?: (res: { ok: boolean; error?: string }) => void) => {
        try {
          await replayCurrentStageAudio();
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
        }
      }
    );

    socket.on(
      "admin:moveQueue",
      async (
        payload: { graduateId: string; direction: "up" | "down" },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await moveInQueue(payload.graduateId, payload.direction);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
        }
      }
    );

    socket.on(
      "admin:removeFromQueue",
      async (
        payload: { graduateId: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await removeFromQueue(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
        }
      }
    );

    socket.on(
      "admin:resetGraduate",
      async (
        payload: { graduateId: string },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await resetGraduateStatus(payload.graduateId);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: String(err) });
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
          ack?.({ ok: false, error: String(err) });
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
