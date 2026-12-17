import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

function createChimeWav(notes: number[], durationSec = 2.0): Buffer {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  const noteSpacing = 0.22;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    for (let n = 0; n < notes.length; n++) {
      const start = n * noteSpacing;
      if (t >= start) {
        const localT = t - start;
        const attack = Math.min(1, localT / 0.02);
        const decay = Math.exp(-localT * 2.4);
        const env = attack * decay;
        const freq = notes[n];
        sample +=
          env *
          (0.65 * Math.sin(2 * Math.PI * freq * localT) +
            0.25 * Math.sin(2 * Math.PI * freq * 2 * localT) +
            0.1 * Math.sin(2 * Math.PI * freq * 3 * localT));
      }
    }

    const clamped = Math.max(-1, Math.min(1, sample * 0.38));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  return buffer;
}

function createPortraitSvg(
  initials: string,
  primary: string,
  secondary: string,
  accent: string
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480" width="400" height="480">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${primary}" />
      <stop offset="100%" stop-color="${secondary}" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="32%" r="60%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.35" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="400" height="480" fill="url(#bg)" />
  <rect width="400" height="480" fill="url(#glow)" />
  <circle cx="200" cy="185" r="78" fill="#ffffff" fill-opacity="0.16" stroke="${accent}" stroke-width="3" />
  <path d="M80 440 C85 335 135 290 200 290 C265 290 315 335 320 440 Z" fill="#ffffff" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.5" stroke-width="2" />
  <!-- Mortarboard Silhouette -->
  <polygon points="200,72 292,102 200,132 108,102" fill="${accent}" fill-opacity="0.92" />
  <rect x="158" y="114" width="84" height="24" rx="4" fill="${accent}" fill-opacity="0.72" />
  <line x1="278" y1="108" x2="278" y2="152" stroke="#fde68a" stroke-width="4" stroke-linecap="round" />
  <circle cx="278" cy="156" r="6" fill="#fde68a" />
  <text x="200" y="206" text-anchor="middle" font-family="Georgia, serif" font-size="56" font-weight="bold" fill="#ffffff" letter-spacing="3">${initials}</text>
  <rect x="120" y="405" width="160" height="3" rx="1.5" fill="${accent}" fill-opacity="0.75" />
</svg>`;
}

async function main() {
  const photosDir = path.join(process.cwd(), "uploads", "photos");
  const audioDir = path.join(process.cwd(), "uploads", "audio");
  fs.mkdirSync(photosDir, { recursive: true });
  fs.mkdirSync(audioDir, { recursive: true });

  const seedGraduates = [
    {
      qrCode: "GRAD-2026-001",
      fullName: "Elena Marie Reyes",
      course: "Bachelor of Science in Computer Science",
      honors: "Summa Cum Laude",
      slug: "elena-reyes",
      initials: "ER",
      colors: ["#0f172a", "#1e3a5f", "#f59e0b"] as const,
      notes: [523.25, 659.25, 783.99, 1046.5], // C5 E5 G5 C6
    },
    {
      qrCode: "GRAD-2026-002",
      fullName: "Marcus David Chen",
      course: "Bachelor of Science in Mechanical Engineering",
      honors: "Magna Cum Laude",
      slug: "marcus-chen",
      initials: "MC",
      colors: ["#111827", "#1e293b", "#38bdf8"] as const,
      notes: [440.0, 554.37, 659.25, 880.0], // A4 C#5 E5 A5
    },
    {
      qrCode: "GRAD-2026-003",
      fullName: "Amara Grace Okafor",
      course: "Bachelor of Arts in Architecture",
      honors: "Cum Laude",
      slug: "amara-okafor",
      initials: "AO",
      colors: ["#1c1917", "#3b1d38", "#fbbf24"] as const,
      notes: [392.0, 493.88, 587.33, 783.99], // G4 B4 D5 G5
    },
  ];

  await prisma.ceremonyState.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      institutionName: "GradScan University",
      ceremonyTitle: "2026 Commencement Exercises",
      currentGraduateId: null,
      isPaused: false,
    },
  });

  for (const grad of seedGraduates) {
    const photoFile = `${grad.slug}.svg`;
    const audioFile = `${grad.slug}.wav`;

    fs.writeFileSync(
      path.join(photosDir, photoFile),
      createPortraitSvg(
        grad.initials,
        grad.colors[0],
        grad.colors[1],
        grad.colors[2]
      ),
      "utf-8"
    );

    fs.writeFileSync(
      path.join(audioDir, audioFile),
      createChimeWav(grad.notes)
    );

    await prisma.graduate.upsert({
      where: { qrCode: grad.qrCode },
      update: {
        fullName: grad.fullName,
        course: grad.course,
        honors: grad.honors,
        photoUrl: `/api/uploads/photos/${photoFile}`,
        audioUrl: `/api/uploads/audio/${audioFile}`,
      },
      create: {
        qrCode: grad.qrCode,
        fullName: grad.fullName,
        course: grad.course,
        honors: grad.honors,
        photoUrl: `/api/uploads/photos/${photoFile}`,
        audioUrl: `/api/uploads/audio/${audioFile}`,
        status: "REGISTERED",
      },
    });
  }

  console.log("Seeded CeremonyState and 3 sample graduates successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
