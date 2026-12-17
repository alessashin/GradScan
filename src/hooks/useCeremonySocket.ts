"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  CeremonySnapshot,
  ScanResponse,
  StageAnnouncementEvent,
} from "@/types/ceremony";

interface UseCeremonySocketOptions {
  onStageAnnouncement?: (event: StageAnnouncementEvent) => void;
}

export function useCeremonySocket(options?: UseCeremonySocketOptions) {
  const [snapshot, setSnapshot] = useState<CeremonySnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const onStageAnnouncementRef = useRef(options?.onStageAnnouncement);

  useEffect(() => {
    onStageAnnouncementRef.current = options?.onStageAnnouncement;
  }, [options?.onStageAnnouncement]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/ceremony", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as CeremonySnapshot;
        setSnapshot(data);
      }
    } catch (err) {
      console.error("Failed to fetch ceremony snapshot:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();

    const socket = io({
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("ceremony:requestSync");
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("ceremony:update", (data: CeremonySnapshot) => {
      setSnapshot(data);
      setLoading(false);
    });

    socket.on("stage:announce", (event: StageAnnouncementEvent) => {
      onStageAnnouncementRef.current?.(event);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [fetchSnapshot]);

  const submitScan = useCallback(async (code: string): Promise<ScanResponse> => {
    const socket = socketRef.current;

    if (socket && socket.connected) {
      return new Promise<ScanResponse>((resolve) => {
        let settled = false;
        const timer = setTimeout(async () => {
          if (settled) return;
          settled = true;
          try {
            const res = await fetch("/api/scan", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code }),
            });
            resolve((await res.json()) as ScanResponse);
          } catch {
            resolve({
              ok: false,
              code: "ERROR",
              message: "Network error submitting scan.",
            });
          }
        }, 4000);

        socket.emit("scan:submit", { code }, (response: ScanResponse) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(response);
        });
      });
    }

    // Fallback to HTTP if socket is temporarily disconnected
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      return (await res.json()) as ScanResponse;
    } catch {
      return {
        ok: false,
        code: "ERROR",
        message: "Unable to reach GradScan server.",
      };
    }
  }, []);

  const sendControl = useCallback(
    async (
      action: string,
      payload?: Record<string, unknown>
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/ceremony/control", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...payload }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) {
          return { ok: false, error: data.error || "Action failed." };
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error performing action." };
      }
    },
    []
  );

  return {
    snapshot,
    connected,
    loading,
    refresh: fetchSnapshot,
    submitScan,
    sendControl,
  };
}
