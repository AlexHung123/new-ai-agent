import { beforeEach, describe, expect, it, vi } from 'vitest';

const { isStudioEnabled } = vi.hoisted(() => ({
  isStudioEnabled: vi.fn(() => true),
}));

vi.mock('./config', async () => {
  const actual = await vi.importActual<typeof import('./config')>('./config');
  return { ...actual, isStudioEnabled };
});

import { createStudioJobForUser } from './createStudioJobForUser';
import type { StudioChatRow } from './createStudioJobForUser';
import type { StudioJob } from './types';

const job: StudioJob = {
  id: 'job_1',
  type: 'infographic',
  status: 'queued',
  item_id: 'a1b2c3d4e5f6g7h8',
  chat_id: 'c1',
  created_at: '2026-11-30T00:00:00Z',
};

const chat: StudioChatRow = {
  id: 'c1',
  userId: '1',
  focusMode: 'agentKnowledge',
  knowledgeFolder: 'private:notes',
};

beforeEach(() => {
  isStudioEnabled.mockReturnValue(true);
});

describe('createStudioJobForUser', () => {
  it('creates a chat row when the client chat has not been persisted yet', async () => {
    const createJob = vi.fn(async () => ({ job }));
    const ensureChat = vi.fn(async () => chat);
    const result = await createStudioJobForUser({
      userId: '1',
      chatId: 'c1',
      body: {
        type: 'infographic',
        pins: [{ library: 'private', path: 'notes' }],
        focusMode: 'agentKnowledge',
      },
      loadChat: async () => null,
      ensureChat,
      createJob,
    });
    expect(ensureChat).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: '1',
        chatId: 'c1',
        focusMode: 'agentKnowledge',
      }),
    );
    expect(createJob).toHaveBeenCalled();
    expect(result.job.id).toBe('job_1');
  });

  it('throws 404 when chat belongs to another user', async () => {
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: { type: 'infographic' },
        loadChat: async () => ({ ...chat, userId: '2' }),
        createJob,
      }),
    ).rejects.toMatchObject({ status: 404, code: 'not_found' });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('rejects non-knowledge focusMode', async () => {
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: { type: 'infographic' },
        loadChat: async () => ({ ...chat, focusMode: 'agentHtml' }),
        createJob,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'bad_request',
      message: 'Studio is only available on Agent Knowledge chats.',
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('rejects empty pins', async () => {
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: { type: 'infographic' },
        loadChat: async () => ({ ...chat, knowledgeFolder: null }),
        createJob,
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Pin a Knowledge folder first.',
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('does not persist a chat when job pins fail validation', async () => {
    const ensureChat = vi.fn();
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: {
          type: 'infographic',
          pins: [{ library: 'public', path: 'sfc' }],
          focusMode: 'agentKnowledge',
        },
        loadChat: async () => null,
        ensureChat,
        createJob,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(ensureChat).not.toHaveBeenCalled();
    expect(createJob).not.toHaveBeenCalled();
  });

  it('does not persist a chat when job pins are an unsafe path', async () => {
    const ensureChat = vi.fn();
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: {
          type: 'infographic',
          pins: [{ library: 'private', path: '../x' }],
          focusMode: 'agentKnowledge',
        },
        loadChat: async () => null,
        ensureChat,
        createJob,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(ensureChat).not.toHaveBeenCalled();
    expect(createJob).not.toHaveBeenCalled();
  });

  it('rejects video_overview as unsupported_type', async () => {
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: { type: 'video_overview' },
        loadChat: async () => chat,
        createJob,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'unsupported_type',
      message: 'Studio type is not available.',
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('accepts quiz as an implemented type', async () => {
    const createJob = vi.fn(async () => ({ job: { ...job, type: 'quiz' as const } }));
    const result = await createStudioJobForUser({
      userId: '1',
      chatId: 'c1',
      body: { type: 'quiz' },
      loadChat: async () => chat,
      createJob,
    });
    expect(result.job.type).toBe('quiz');
    expect(createJob).toHaveBeenCalledWith(
      '1',
      expect.objectContaining({
        type: 'quiz',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'notes' }],
      }),
    );
  });

  it('accepts html_poster as a Phase 1 type', async () => {
    const createJob = vi.fn(async () => ({ job: { ...job, type: 'html_poster' as const } }));
    const result = await createStudioJobForUser({
      userId: '1',
      chatId: 'c1',
      body: { type: 'html_poster' },
      loadChat: async () => chat,
      createJob,
    });
    expect(result.job.type).toBe('html_poster');
    expect(createJob).toHaveBeenCalledWith(
      '1',
      expect.objectContaining({
        type: 'html_poster',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'notes' }],
      }),
    );
  });

  it('uses chat knowledgeFolder pins on the happy path', async () => {
    const createJob = vi.fn(async () => ({ job }));
    const result = await createStudioJobForUser({
      userId: '1',
      chatId: 'c1',
      body: { type: 'infographic' },
      loadChat: async () => chat,
      createJob,
    });
    expect(result.job.id).toBe('job_1');
    expect(createJob).toHaveBeenCalledWith(
      '1',
      expect.objectContaining({
        type: 'infographic',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'notes' }],
      }),
    );
  });

  it('accepts a 4096-character instruction including multibyte characters', async () => {
    const createJob = vi.fn(async () => ({ job }));
    const instruction = '字'.repeat(4096);
    expect(new TextEncoder().encode(instruction).length).toBeGreaterThan(4096);
    const result = await createStudioJobForUser({
      userId: '1',
      chatId: 'c1',
      body: { type: 'infographic', instruction },
      loadChat: async () => chat,
      createJob,
    });
    expect(result.job.id).toBe('job_1');
    expect(createJob).toHaveBeenCalledWith(
      '1',
      expect.objectContaining({ instruction }),
    );
  });

  it('rejects an instruction longer than 4096 characters', async () => {
    const createJob = vi.fn();
    await expect(
      createStudioJobForUser({
        userId: '1',
        chatId: 'c1',
        body: { type: 'infographic', instruction: 'a'.repeat(4097) },
        loadChat: async () => chat,
        createJob,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'bad_request',
      message: 'Instruction is too long.',
    });
    expect(createJob).not.toHaveBeenCalled();
  });
});
