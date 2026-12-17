import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  webpack: (config, { dev }) => {
    if (dev) {
      const existingIgnored = config.watchOptions?.ignored;
      const ignoredList = Array.isArray(existingIgnored)
        ? existingIgnored.filter((item): item is string => typeof item === "string")
        : typeof existingIgnored === "string"
          ? [existingIgnored]
          : [];

      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          ...ignoredList,
          "**/prisma/**",
          "**/uploads/**",
        ],
      };
    }
    return config;
  },
};

export default nextConfig;
