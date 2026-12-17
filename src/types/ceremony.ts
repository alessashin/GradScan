export type GraduateStatus = "REGISTERED" | "ON_DECK" | "ON_STAGE" | "COMPLETED";

export interface GraduateDTO {
  id: string;
  qrCode: string;
  fullName: string;
  course: string;
  honors: string | null;
  photoUrl: string | null;
  audioUrl: string | null;
  status: GraduateStatus;
  queuePosition: number | null;
  scannedAt: string | null;
  presentedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CeremonySettingsDTO {
  id: number;
  institutionName: string;
  ceremonyTitle: string;
  currentGraduateId: string | null;
  isPaused: boolean;
  updatedAt: string;
}

export interface CeremonySnapshot {
  ceremony: CeremonySettingsDTO;
  currentGraduate: GraduateDTO | null;
  queue: GraduateDTO[];
  graduates: GraduateDTO[];
  stats: {
    total: number;
    registered: number;
    onDeck: number;
    onStage: number;
    completed: number;
  };
}

export interface StageAnnouncementEvent {
  graduate: GraduateDTO;
  nonce: string;
  isReplay: boolean;
}

export interface ScanResponse {
  ok: boolean;
  code:
    | "QUEUED"
    | "NOT_FOUND"
    | "DUPLICATE_ON_DECK"
    | "DUPLICATE_ON_STAGE"
    | "DUPLICATE_COMPLETED"
    | "INVALID_INPUT"
    | "ERROR";
  message: string;
  graduate?: GraduateDTO;
  queuePosition?: number | null;
  snapshot?: CeremonySnapshot;
}

export interface ControlResponse {
  ok: boolean;
  error?: string;
  message?: string;
  snapshot?: CeremonySnapshot;
  announced?: GraduateDTO | null;
  graduate?: GraduateDTO | null;
}
