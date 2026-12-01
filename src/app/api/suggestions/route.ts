import { NextResponse } from 'next/server';
import {
  questionLocaleFromLanguage,
  questionsFromPins,
} from '@/lib/chat/pinQuestions';
import { unauthorized, userIdFrom } from '@/lib/knowledge/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function lastUserContent(chatHistory: unknown): string {
  if (!Array.isArray(chatHistory)) return '';
  for (let i = chatHistory.length - 1; i >= 0; i -= 1) {
    const item = chatHistory[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as { role?: unknown; content?: unknown };
    if (rec.role === 'user' && typeof rec.content === 'string') return rec.content;
  }
  return '';
}

export async function POST(req: Request) {
  const userId = userIdFrom(req);
  if (!userId) return unauthorized();
  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
  } catch {
    body = {};
  }
  const knowledgeFolder =
    typeof body.knowledgeFolder === 'string' ? body.knowledgeFolder : '';
  const locale = questionLocaleFromLanguage(
    typeof body.locale === 'string' ? body.locale : undefined,
  );
  return NextResponse.json({
    suggestions: questionsFromPins(knowledgeFolder, {
      locale,
      lastUserMessage: lastUserContent(body.chatHistory),
    }),
  });
}
