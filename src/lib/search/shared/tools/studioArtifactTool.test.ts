import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runWithWritingTurn } from '../runtime/writingTurnContext';
import { STUDIO_UNAVAILABLE_MESSAGE } from '@/lib/studio/config';
import { createStudioArtifactTool } from './studioArtifactTool';

function textOf(result: { content: Array<{ type?: string; text?: string }> }): string {
  const first = result.content[0];
  return first && 'text' in first ? String(first.text) : '';
}

describe('createStudioArtifactTool contracts', () => {
  it('does not fetch /api/studio/jobs', () => {
    const src = readFileSync(
      path.join(__dirname, 'studioArtifactTool.ts'),
      'utf8',
    );
    expect(src).not.toMatch(/fetch\(/);
    expect(src).not.toMatch(/\/api\/studio\/jobs/);
    expect(src).toMatch(/createStudioJobForUser/);
  });

  it('schema omits user_id and pins', () => {
    const src = readFileSync(
      path.join(__dirname, 'studioArtifactTool.ts'),
      'utf8',
    );
    expect(src).toMatch(/create_studio_artifact/);
    expect(src).not.toMatch(/user_id/);
  });
});

describe('createStudioArtifactTool execute', () => {
  it('errors when no user is bound', async () => {
    const tool = createStudioArtifactTool();
    const result = await tool.execute('t1', { type: 'infographic' });
    expect(result.details).toMatchObject({
      ok: false,
      error: 'No user bound',
    });
  });

  it('errors when pins are empty', async () => {
    const createJob = vi.fn();
    const tool = createStudioArtifactTool({ createJob });
    const result = await runWithWritingTurn(
      {
        userId: '1',
        chatId: 'c1',
        pin: null,
        mentionedDocuments: [],
        tree: null,
        scopes: [],
      },
      () => tool.execute('t1', { type: 'infographic' }),
    );
    expect(result.details).toMatchObject({
      ok: false,
      error: 'Pin a Knowledge folder first.',
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('errors when chatId is missing', async () => {
    const createJob = vi.fn();
    const tool = createStudioArtifactTool({ createJob });
    const result = await runWithWritingTurn(
      {
        userId: '1',
        pin: 'notes',
        mentionedDocuments: [],
        tree: null,
        scopes: [{ path: 'notes', library: 'private' }],
      },
      () => tool.execute('t1', { type: 'infographic' }),
    );
    expect(result.details).toMatchObject({
      ok: false,
      error: 'chatId is required',
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('errors when Studio is disabled', async () => {
    const createJob = vi.fn();
    const tool = createStudioArtifactTool({
      createJob,
      isEnabled: () => false,
    });
    const result = await runWithWritingTurn(
      {
        userId: '1',
        chatId: 'c1',
        pin: 'notes',
        mentionedDocuments: [],
        tree: null,
        scopes: [{ path: 'notes', library: 'private' }],
      },
      () => tool.execute('t1', { type: 'infographic' }),
    );
    expect(result.details).toMatchObject({
      ok: false,
      error: STUDIO_UNAVAILABLE_MESSAGE,
    });
    expect(createJob).not.toHaveBeenCalled();
  });

  it('creates a job in-process and tells the model not to paste HTML', async () => {
    const createJob = vi.fn(async () => ({
      job: {
        id: 'job_1',
        type: 'infographic' as const,
        status: 'queued' as const,
        item_id: 'item_1',
        chat_id: 'c1',
        created_at: '2026-11-30T00:00:00Z',
      },
    }));
    const tool = createStudioArtifactTool({
      createJob,
      isEnabled: () => true,
    });
    const result = await runWithWritingTurn(
      {
        userId: '1',
        chatId: 'c1',
        pin: 'notes',
        mentionedDocuments: [],
        tree: null,
        scopes: [{ path: 'notes', library: 'private' }],
      },
      () =>
        tool.execute('t1', {
          type: 'infographic',
          title: 'Overview',
          instruction: 'Keep labels exact',
        }),
    );
    expect(createJob).toHaveBeenCalledWith({
      userId: '1',
      chatId: 'c1',
      body: {
        type: 'infographic',
        title: 'Overview',
        instruction: 'Keep labels exact',
        pins: [{ library: 'private', path: 'notes' }],
      },
    });
    expect(result.details).toMatchObject({
      ok: true,
      jobId: 'job_1',
      itemId: 'item_1',
      instruction: 'Tell the user the item will appear in Studio. Do not paste HTML.',
    });
    expect(textOf(result)).not.toMatch(/fetch\(/);
  });

  it('accepts html_poster', async () => {
    const createJob = vi.fn(async () => ({
      job: {
        id: 'job_2',
        type: 'html_poster' as const,
        status: 'queued' as const,
        item_id: 'item_2',
        chat_id: 'c1',
        created_at: '2026-11-30T00:00:00Z',
      },
    }));
    const tool = createStudioArtifactTool({
      createJob,
      isEnabled: () => true,
    });
    const result = await runWithWritingTurn(
      {
        userId: '1',
        chatId: 'c1',
        pin: 'notes',
        mentionedDocuments: [],
        tree: null,
        scopes: [{ path: 'notes', library: 'private' }],
      },
      () => tool.execute('t1', { type: 'html_poster' }),
    );
    expect(createJob).toHaveBeenCalledWith({
      userId: '1',
      chatId: 'c1',
      body: {
        type: 'html_poster',
        pins: [{ library: 'private', path: 'notes' }],
      },
    });
    expect(result.details).toMatchObject({
      ok: true,
      jobId: 'job_2',
      itemId: 'item_2',
    });
  });
});
