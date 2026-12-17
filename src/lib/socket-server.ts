import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import type {
  CeremonySnapshot,
  GraduateDTO,
  StageAnnouncementEvent,
} from "@/types/ceremony";

const globalForSocket = globalThis as unknown as {
  __gradscan_io?: SocketIOServer;
};

export function setIO(io: SocketIOServer): void {
  globalForSocket.__gradscan_io = io;
}

export function getIO(): SocketIOServer | null {
  return globalForSocket.__gradscan_io ?? null;
}

export function broadcastCeremonySnapshot(snapshot: CeremonySnapshot): void {
  const io = getIO();
  if (io) {
    io.emit("ceremony:update", snapshot);
  }
}

export function broadcastStageAnnouncement(
  graduate: GraduateDTO,
  isReplay = false
): void {
  const io = getIO();
  if (io) {
    const payload: StageAnnouncementEvent = {
      graduate,
      nonce: crypto.randomUUID(),
      isReplay,
    };
    io.emit("stage:announce", payload);
  }
}
