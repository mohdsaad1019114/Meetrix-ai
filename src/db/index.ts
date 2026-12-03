import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

export function getDb(): NeonHttpDatabase<typeof schema> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not configured. Add it to .env.local or your environment.",
    );
  }
  if (!cachedDb) {
    const sql = neon(databaseUrl);
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}
