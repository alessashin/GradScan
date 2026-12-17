# GradScan — Automated Graduation Ceremony System

GradScan is a full-stack QR-based automated graduation ceremony system built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **SQLite (Prisma)**, and **Socket.io**.

## Features & Routes

- **`/` — Launch Portal**: Live ceremony summary and quick navigation to all three views.
- **`/admin` — Admin Console**:
  - Add, edit, search, filter, and delete graduates (Full Name, Course/Degree, Honors, Portrait Photo, and Name Announcement Audio).
  - Upload audio files (`MP3`, `WAV`, `OGG`, `M4A`, `WEBM`) **or record voice announcements directly in the browser** via the microphone (`MediaRecorder` API).
  - Generate and download printable individual QR Graduate Passes (PNG or direct print) and print a full sheet of all graduate QR badges.
  - Control the live ceremony queue in real time: advance to the next graduate, reorder the On Deck queue, promote a graduate directly to stage, replay stage audio, clear the stage, or reset statuses for rehearsals.
- **`/scan` — Mobile Usher QR Scanner**:
  - Camera-based QR scanner powered by `html5-qrcode` (with rear/front camera toggle, image-file scan fallback, and manual code entry).
  - Duplicate-scan protection on both client and server (prevents re-queuing graduates already On Deck, On Stage, or Completed).
  - Real-time WebSocket (`Socket.io`) updates that immediately sync scanned graduates into the live "On Deck" queue.
- **`/stage` — Fullscreen Projector / LED Wall Display**:
  - Fullscreen ceremonial presentation view listening for real-time WebSocket updates.
  - Displays the active graduate's framed portrait photo, full name, course, and academic honors badge.
  - Automatically plays the graduate's pre-recorded name announcement audio (with replay support from `/admin`).

---

## Project Structure

```text
GradScan/
├── prisma/
│   ├── schema.prisma               # SQLite Prisma schema (Graduate & CeremonyState)
│   └── seed.ts                     # Seeds 3 sample graduates + sample portraits & audio
├── server.ts                       # Custom HTTP server combining Next.js + Socket.io
├── uploads/                        # Local storage for uploaded photos & audio
│   ├── photos/
│   └── audio/
├── src/
│   ├── app/
│   │   ├── admin/page.tsx          # /admin route
│   │   ├── scan/page.tsx           # /scan route
│   │   ├── stage/page.tsx          # /stage route
│   │   ├── api/
│   │   │   ├── ceremony/route.ts           # GET snapshot, PATCH ceremony settings
│   │   │   ├── ceremony/control/route.ts   # POST live queue & stage controls
│   │   │   ├── graduates/route.ts          # GET list, POST create (multipart upload)
│   │   │   ├── graduates/[id]/route.ts     # GET, PATCH, DELETE graduate
│   │   │   ├── scan/route.ts               # POST QR scan endpoint
│   │   │   └── uploads/[...path]/route.ts  # Serves uploaded images & audio (with Range)
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/admin/
│   │   ├── AudioRecorderInput.tsx  # Audio upload + browser microphone recorder
│   │   ├── GraduateFormModal.tsx   # Create / Edit graduate modal
│   │   ├── QrCodeModal.tsx         # Single printable QR pass & PNG downloader
│   │   └── PrintAllQrSheet.tsx     # Bulk printable QR badge sheet
│   ├── hooks/
│   │   └── useCeremonySocket.ts    # Client Socket.io hook with live state sync
│   ├── lib/
│   │   ├── ceremony-service.ts     # Transactional queue, scan & stage logic
│   │   ├── prisma.ts               # Prisma Client singleton
│   │   ├── socket-server.ts        # Global Socket.io broadcaster
│   │   └── uploads.ts              # Upload validation & disk storage helpers
│   └── types/
│       └── ceremony.ts             # Shared TypeScript DTOs
└── package.json
```

---

## Sample Seed Data

Running `npm run db:seed` creates **3 sample graduates** along with generated portrait SVGs and playable `.wav` chime announcements so you can test `/admin`, `/scan`, and `/stage` right away:

| QR Code | Full Name | Course | Honors |
| :--- | :--- | :--- | :--- |
| `GRAD-2026-001` | Elena Marie Reyes | Bachelor of Science in Computer Science | Summa Cum Laude |
| `GRAD-2026-002` | Marcus David Chen | Bachelor of Science in Mechanical Engineering | Magna Cum Laude |
| `GRAD-2026-003` | Amara Grace Okafor | Bachelor of Arts in Architecture | Cum Laude |

---

## Running Locally on Ubuntu

### 1. Prerequisites (Ubuntu 22.04 / 24.04+)

Ensure **Node.js (v20 LTS or newer)** and **npm** are installed:

```bash
sudo apt update
sudo apt install -y curl build-essential sqlite3

# Install Node.js 22 LTS (skip if Node >= 20 is already installed)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

node -v
npm -v
```

### 2. Install Dependencies & Configure Environment

```bash
cd /path/to/GradScan
npm install

# Copy environment template if .env does not exist
cp -n .env.example .env
```

Default `.env`:
```env
DATABASE_URL="file:./dev.db"
PORT=3000
HOSTNAME=0.0.0.0
```

### 3. Initialize SQLite Database & Seed Sample Data

```bash
npx prisma generate
npm run db:push
npm run db:seed
```

*(To wipe and re-seed the database later, run `npm run db:reset`.)*

### 4. Start the Application

**Development mode (hot reload):**
```bash
npm run dev
```

**Production mode (recommended for live ceremonies):**
```bash
npm run build
npm run start
```

Open in your browser:
- **Admin Console:** `http://localhost:3000/admin`
- **QR Scanner:** `http://localhost:3000/scan`
- **Stage Display:** `http://localhost:3000/stage`

---

## Quick Test Walkthrough

1. Open **`http://localhost:3000/stage`** in one browser window/monitor and click anywhere once to unlock stage audio playback.
2. Open **`http://localhost:3000/admin`** in a second window to see the 3 seeded graduates and print/download their QR codes.
3. Open **`http://localhost:3000/scan`** on your phone or in a third tab, scan a graduate's QR code (or type `GRAD-2026-001` in Manual Code Lookup), and verify:
   - The graduate appears immediately in the **On Deck** queue in `/admin` and `/scan`.
   - Scanning `GRAD-2026-001` a second time is blocked with a **Duplicate Scan Blocked** warning.
4. In `/admin`, click **Next Graduate** — `/stage` updates instantly with the graduate's portrait, name, course, honors, and plays their audio announcement.

---

## Mobile Camera & LAN Tip (Ubuntu)

The server binds to `0.0.0.0:3000`, so phones on the same Wi-Fi network can connect via `http://<YOUR_UBUNTU_LAN_IP>:3000/scan` (find your IP with `hostname -I`).

> **Note on Mobile Camera Permissions:** Mobile browsers require **HTTPS** (a secure context) to access the camera on non-`localhost` IP addresses. For live ceremonies over Wi-Fi, put a local HTTPS reverse proxy (such as **Caddy** or **nginx + mkcert**) in front of `http://localhost:3000`, or forward the port via `adb reverse tcp:3000 tcp:3000` when testing on an Android device over USB.
