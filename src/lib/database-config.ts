import type { PoolConfig } from "pg";

/** Reject silent typos instead of accidentally allocating hundreds of connections. */
export function boundedInteger(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
  name: string,
) {
  if (value === undefined || value === "") return fallback;
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < min ||
    Number(value) > max
  ) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return Number(value);
}

export function databasePoolConfig(
  connectionString: string,
  env: Record<string, string | undefined> = process.env,
): PoolConfig {
  const url = new URL(connectionString);
  const local =
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.searchParams.has("host");
  // pg parses sslmode/sslrootcert itself. Do not override a supplied TLS policy.
  const explicitTls = ["sslmode", "sslcert", "sslkey", "sslrootcert"].some(
    (key) => url.searchParams.has(key),
  );
  const supabase = /(?:^|\.)supabase\.(?:co|com)$/.test(url.hostname);
  return {
    connectionString,
    ...(!explicitTls && supabase && !local
      ? {
          ssl: {
            rejectUnauthorized: true,
            ...(env.DB_SSL_CA
              ? { ca: env.DB_SSL_CA.replace(/\\n/g, "\n") }
              : {}),
          },
        }
      : {}),
    max: boundedInteger(env.DB_POOL_MAX, 4, 1, 20, "DB_POOL_MAX"),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: boundedInteger(
      env.DB_CONNECT_TIMEOUT_MS,
      10000,
      1000,
      60000,
      "DB_CONNECT_TIMEOUT_MS",
    ),
    // Server-side cancellation, not just a client timeout leaving SQL running.
    statement_timeout: boundedInteger(
      env.DB_STATEMENT_TIMEOUT_MS,
      15000,
      1000,
      120000,
      "DB_STATEMENT_TIMEOUT_MS",
    ),
    idle_in_transaction_session_timeout: 15000,
    keepAlive: true,
    application_name: "moviemovie",
  };
}
