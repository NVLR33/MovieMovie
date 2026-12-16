import { NextResponse } from "next/server";

// Keep a tombstone for old tabs and confirmation buttons. Do not parse the body,
// load sessions or touch the database: no retired proposal may be executed.
export async function POST() {
  return NextResponse.json(
    { error: "Кинопомощник отключён. Используй обычный поиск в каталоге." },
    { status: 410, headers: { "Cache-Control": "private, no-store" } },
  );
}
