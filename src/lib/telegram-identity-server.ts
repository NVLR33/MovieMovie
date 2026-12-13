import { sql } from "drizzle-orm";
import type { db } from "@/db";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function telegramIdentity(
  tx: Pick<Tx, "execute">,
  telegramId: string,
) {
  const result = await tx.execute(
    sql`SELECT DISTINCT u.id FROM mg_users u LEFT JOIN mg_account_identities i ON i.user_id=u.id AND i.provider='telegram' WHERE NOT u.is_suspended AND (u.telegram_id=${telegramId} OR i.subject=${telegramId})`,
  );
  return result.rows.length === 1 ? Number(result.rows[0].id) : null;
}
