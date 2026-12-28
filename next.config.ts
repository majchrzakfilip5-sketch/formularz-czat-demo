import { existsSync } from "node:fs";
import type { NextConfig } from "next";

// Klucz na własnym komputerze. Pliku nie ma w repo, a na serwerze klucz jest w ustawieniach hostingu.
if (!process.env.OPENAI_API_KEY && existsSync("apikey.env")) {
  // Pusty wpis z .env.local zablokowałby wczytanie właściwego.
  delete process.env.OPENAI_API_KEY;
  process.loadEnvFile("apikey.env");
}

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
