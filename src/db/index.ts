import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databasePoolConfig } from "@/lib/database-config";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl)
  throw new Error("DATABASE_URL is required in the server environment");

// Next can bundle route handlers and RSC separately in one long-lived process.
// Share their pool in production too; the configured limit is per OS process.
const globalForDb = globalThis as typeof globalThis & { __mgPool?: Pool };
function createPool() {
  const result = new Pool(databasePoolConfig(databaseUrl!));
  // An idle socket can be closed by a remote pooler/network. Without a listener,
  // pg emits an unhandled error and may take down the entire Node process.
  result.on("error", (error: NodeJS.ErrnoException) => {
    console.error("[DB] Idle connection lost", {
      code: error.code || "UNKNOWN",
    });
  });
  if (process.env.DB_POOL_DIAGNOSTICS === "true") {
    const timer = setInterval(
      () =>
        console.info("[DB] Pool", {
          total: result.totalCount,
          idle: result.idleCount,
          waiting: result.waitingCount,
        }),
      30000,
    );
    timer.unref();
    result.once("end", () => clearInterval(timer));
  }
  return result;
}
export const pool = (globalForDb.__mgPool ??= createPool());
export const db = drizzle(pool);
