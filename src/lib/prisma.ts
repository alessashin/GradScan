import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __gradscan_prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.__gradscan_prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__gradscan_prisma = prisma;
}
