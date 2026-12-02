import db from '@/lib/db';
import { chats } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { isKnowledgeFocusMode } from '@/lib/agents';
import { formatKnowledgePins, parseKnowledgePins } from '@/lib/knowledge/library';
import { getStudioConfig, isStudioEnabled } from './config';
import { StudioError, unavailableStudioError } from './errors';
import { validateStudioJobPins } from './pins';
import { createStudioJob, logStudioDebug } from './studioClient';
import { isStudioImplementedType, type StudioJob, type StudioPin } from './types';

export type StudioChatRow = {
  id: string;
  userId: string;
  focusMode: string;
  knowledgeFolder: string | null;
};

export type CreateStudioJobBody = {
  type: string;
  title?: string;
  instruction?: string;
  pins?: StudioPin[];
  previousItemId?: string;
  chatId?: string;
  focusMode?: string;
};

const MAX_TITLE_CHARS = 200;
const MAX_INSTRUCTION_CHARS = 4096;

function toStudioChatRow(row: {
  id: string;
  userId: string;
  focusMode: string;
  knowledgeFolder?: string | null;
}): StudioChatRow {
  return {
    id: row.id,
    userId: row.userId,
    focusMode: row.focusMode,
    knowledgeFolder: row.knowledgeFolder ?? null,
  };
}

/** Returns null when the chat row has not been persisted yet (new client-side chat). */
export async function getStudioChat(
  userId: string,
  chatId: string,
): Promise<StudioChatRow | null> {
  const row = await db.query.chats.findFirst({
    where: eq(chats.id, chatId),
  });
  if (!row) return null;
  if (row.userId !== userId) {
    throw new StudioError(404, 'Chat not found.', 'not_found');
  }
  return toStudioChatRow(row);
}

export async function loadStudioChat(
  userId: string,
  chatId: string,
): Promise<StudioChatRow> {
  const chat = await getStudioChat(userId, chatId);
  if (!chat) {
    throw new StudioError(404, 'Chat not found.', 'not_found');
  }
  return chat;
}

export async function ensureStudioChat(input: {
  userId: string;
  chatId: string;
  focusMode?: string;
  knowledgeFolder?: string | null;
  title?: string;
}): Promise<StudioChatRow> {
  const existing = await getStudioChat(input.userId, input.chatId);
  if (existing) {
    if (
      input.knowledgeFolder !== undefined &&
      input.knowledgeFolder !== existing.knowledgeFolder
    ) {
      await db
        .update(chats)
        .set({ knowledgeFolder: input.knowledgeFolder })
        .where(eq(chats.id, input.chatId));
      return { ...existing, knowledgeFolder: input.knowledgeFolder };
    }
    return existing;
  }
  const focusMode =
    input.focusMode && isKnowledgeFocusMode(input.focusMode)
      ? input.focusMode
      : 'agentKnowledge';
  await db.insert(chats).values({
    id: input.chatId,
    title: (input.title || '').trim() || 'New chat',
    userId: input.userId,
    createdAt: new Date().toString(),
    focusMode,
    knowledgeFolder: input.knowledgeFolder ?? null,
    files: [],
  });
  return {
    id: input.chatId,
    userId: input.userId,
    focusMode,
    knowledgeFolder: input.knowledgeFolder ?? null,
  };
}

async function defaultLoadChat(chatId: string): Promise<StudioChatRow | null> {
  const row = await db.query.chats.findFirst({
    where: eq(chats.id, chatId),
  });
  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    focusMode: row.focusMode,
    knowledgeFolder: row.knowledgeFolder ?? null,
  };
}

export async function createStudioJobForUser(input: {
  userId: string;
  chatId: string;
  body: CreateStudioJobBody;
  loadChat?: (chatId: string) => Promise<StudioChatRow | null>;
  ensureChat?: typeof ensureStudioChat;
  createJob?: typeof createStudioJob;
}): Promise<{ job: StudioJob }> {
  const studioBaseUrl = getStudioConfig().baseUrl;
  const logJob = (fields: Record<string, unknown>) => {
    logStudioDebug({
      baseUrl: studioBaseUrl,
      userId: input.userId,
      chatId: input.chatId,
      path: '/v1/studio/jobs',
      ...fields,
    });
  };
  if (!isStudioEnabled()) {
    logJob({ status: 503, message: 'Studio is unavailable.', pins: input.body.pins ?? null });
    throw unavailableStudioError();
  }

  const loadChat = input.loadChat ?? defaultLoadChat;
  const ensureChat = input.ensureChat ?? ensureStudioChat;
  const createJob = input.createJob ?? createStudioJob;
  let chat = await loadChat(input.chatId);
  if (chat && chat.userId !== input.userId) {
    throw new StudioError(404, 'Chat not found.', 'not_found');
  }
  if (chat && !isKnowledgeFocusMode(chat.focusMode)) {
    throw new StudioError(
      400,
      'Studio is only available on Agent Knowledge chats.',
      'bad_request',
    );
  }

  const type = typeof input.body.type === 'string' ? input.body.type : '';
  if (!isStudioImplementedType(type)) {
    throw new StudioError(
      400,
      'Studio type is not available.',
      'unsupported_type',
    );
  }

  const title =
    typeof input.body.title === 'string' ? input.body.title.trim() : '';
  if (title.length > MAX_TITLE_CHARS) {
    throw new StudioError(400, 'Title is too long.', 'bad_request');
  }
  const instruction =
    typeof input.body.instruction === 'string' ? input.body.instruction : '';
  if (instruction && instruction.length > MAX_INSTRUCTION_CHARS) {
    throw new StudioError(400, 'Instruction is too long.', 'bad_request');
  }

  const fromBody = Array.isArray(input.body.pins) ? input.body.pins : [];
  const pinsInput =
    fromBody.length > 0
      ? fromBody
      : parseKnowledgePins(chat?.knowledgeFolder).map((pin) => ({
          library: pin.library,
          path: pin.path,
        }));
  const validated = validateStudioJobPins(pinsInput);
  if (!validated.ok) {
    logJob({
      pins: pinsInput,
      status: validated.status,
      message: validated.message,
    });
    throw new StudioError(validated.status, validated.message, validated.error);
  }
  logJob({
    pins: validated.pins,
    type,
    message: 'createStudioJobForUser sending job',
  });

  if (!chat) {
    chat = await ensureChat({
      userId: input.userId,
      chatId: input.chatId,
      focusMode: input.body.focusMode,
      knowledgeFolder: formatKnowledgePins(validated.pins) || null,
      title: typeof input.body.title === 'string' ? input.body.title : undefined,
    });
  }

  return createJob(input.userId, {
    type,
    title: title || undefined,
    instruction: instruction || undefined,
    pins: validated.pins,
    previousItemId: input.body.previousItemId,
    chatId: input.chatId,
  });
}
