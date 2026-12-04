import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  for (const envFile of [".env.local", ".env"]) {
    if (existsSync(envFile) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(envFile);
      break;
    }
  }
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
