import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { getUser } from '@/lib/auth';
import { sharedChoiceCommand } from '@/lib/shared-choice-server';
import { readJsonObject, requireSameOrigin, RequestError, requestFailure } from '@/lib/request-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
async function respond(req: NextRequest, read: boolean) {
  try {
    requireSameOrigin(req);
    const user = await getUser();
    if (!user) throw new RequestError('Войди, чтобы выбирать кино вместе', 401);
    const body = read ? { action: req.nextUrl.searchParams.has('roomId') ? 'read' : 'list', roomId: req.nextUrl.searchParams.get('roomId') } : await readJsonObject(req);
    const result = await db.transaction(tx => sharedChoiceCommand(tx, user.id, body));
    return NextResponse.json(result, { headers });
  } catch (error) {
    const response = requestFailure(error);
    Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
    return response;
  }
}
export async function GET(req: NextRequest) { return respond(req, true); }
export async function POST(req: NextRequest) { return respond(req, false); }
