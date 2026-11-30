import db from '@/lib/db';
import { chats } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { isKnowledgeFocusMode } from '@/lib/agents';
import { parseKnowledgePins } from '@/lib/knowledge/library';
import { isStudioEnabled } from './config';
import { StudioError, unavailableStudioError } from './errors';
import { validateStudioJobPins } from './pins';
import { createStudioJob } from './studioClient';
import { STUDIO_PHASE1_TYPES, type StudioJob, type StudioPin } from './types';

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
};

const MAX_TITLE_CHARS = 200;
const MAX_INSTRUCTION_BYTES = 4096;

export async function loadStudioChat(
  userId: string,
  chatId: string,
): Promise<StudioChatRow> {
  const row = await db.query.chats.findFirst({
    where: eq(chats.id, chatId),
  });
  if (!row || row.userId !== userId) {
    throw new StudioError(404, 'Chat not found.', 'not_found');
  }
  return {
    id: row.id,
    userId: row.userId,
    focusMode: row.focusMode,
    knowledgeFolder: row.knowledgeFolder ?? null,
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

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export async function createStudioJobForUser(input: {
  userId: string;
  chatId: string;
  body: CreateStudioJobBody;
  loadChat?: (chatId: string) => Promise<StudioChatRow | null>;
  createJob?: typeof createStudioJob;
}): Promise<{ job: StudioJob }> {
  if (!isStudioEnabled()) throw unavailableStudioError();

  const loadChat = input.loadChat ?? defaultLoadChat;
  const createJob = input.createJob ?? createStudioJob;
  const chat = await loadChat(input.chatId);
  if (!chat || chat.userId !== input.userId) {
    throw new StudioError(404, 'Chat not found.', 'not_found');
  }
  if (!isKnowledgeFocusMode(chat.focusMode)) {
    throw new StudioError(
      400,
      'Studio is only available on Agent Knowledge chats.',
      'bad_request',
    );
  }

  const type = typeof input.body.type === 'string' ? input.body.type : '';
  if (!(STUDIO_PHASE1_TYPES as readonly string[]).includes(type)) {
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
  if (instruction && utf8Bytes(instruction) > MAX_INSTRUCTION_BYTES) {
    throw new StudioError(400, 'Instruction is too long.', 'bad_request');
  }

  const fromBody = Array.isArray(input.body.pins) ? input.body.pins : [];
  const pinsInput =
    fromBody.length > 0
      ? fromBody
      : parseKnowledgePins(chat.knowledgeFolder).map((pin) => ({
          library: pin.library,
          path: pin.path,
        }));
  const validated = validateStudioJobPins(pinsInput);
  if (!validated.ok) {
    throw new StudioError(validated.status, validated.message, validated.error);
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
