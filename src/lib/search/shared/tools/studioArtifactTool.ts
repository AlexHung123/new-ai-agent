import { Type } from 'typebox';
import type { AgentTool } from '@earendil-works/pi-agent-core';
import {
  createStudioJobForUser,
  type CreateStudioJobBody,
} from '@/lib/studio/createStudioJobForUser';
import { isStudioEnabled, STUDIO_UNAVAILABLE_MESSAGE } from '@/lib/studio/config';
import { StudioError } from '@/lib/studio/errors';
import {
  getWritingTurnContext,
  writingTurnScopes,
} from '../runtime/writingTurnContext';
import { jsonToolResult } from '../runtime/piToolResult';

type StudioArtifactToolDeps = {
  createJob?: typeof createStudioJobForUser;
  isEnabled?: () => boolean;
};

export function createStudioArtifactTool(
  deps?: StudioArtifactToolDeps,
): AgentTool {
  const createJob = deps?.createJob ?? createStudioJobForUser;
  const enabled = deps?.isEnabled ?? isStudioEnabled;
  return {
    name: 'create_studio_artifact',
    label: 'Create Studio artifact',
    description:
      'Create a Studio artifact from the current pinned Knowledge folders. Pass type, optional title, and optional instruction only. The host injects pins and user. Tell the user the item will appear in Studio. Do not paste HTML.',
    parameters: Type.Object({
      type: Type.String({
        description: 'Studio artifact type. Phase 1 supports infographic (PNG) and html_poster (HTML).',
      }),
      title: Type.Optional(
        Type.String({ description: 'Short title for the artifact' }),
      ),
      instruction: Type.Optional(
        Type.String({ description: 'Extra guidance for the generator' }),
      ),
    }),
    execute: async (_id, args) => {
      const ctx = getWritingTurnContext();
      const userId = ctx?.userId;
      if (!userId) {
        return jsonToolResult({ ok: false, error: 'No user bound' });
      }
      const pins = writingTurnScopes(ctx).map((scope) => ({
        library: scope.library,
        path: scope.path,
      }));
      if (pins.length === 0) {
        return jsonToolResult({
          ok: false,
          error: 'Pin a Knowledge folder first.',
        });
      }
      const chatId = ctx?.chatId?.trim();
      if (!chatId) {
        return jsonToolResult({ ok: false, error: 'chatId is required' });
      }
      if (!enabled()) {
        return jsonToolResult({
          ok: false,
          error: STUDIO_UNAVAILABLE_MESSAGE,
        });
      }
      const rec = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
      const body: CreateStudioJobBody = {
        type: typeof rec.type === 'string' ? rec.type : '',
        pins,
      };
      if (typeof rec.title === 'string') body.title = rec.title;
      if (typeof rec.instruction === 'string') body.instruction = rec.instruction;
      try {
        const result = await createJob({ userId, chatId, body });
        return jsonToolResult({
          ok: true,
          jobId: result.job.id,
          itemId: result.job.item_id,
          instruction:
            'Tell the user the item will appear in Studio. Do not paste HTML.',
        });
      } catch (error) {
        const message =
          error instanceof StudioError
            ? error.message
            : error instanceof Error
              ? error.message
              : STUDIO_UNAVAILABLE_MESSAGE;
        return jsonToolResult({ ok: false, error: message });
      }
    },
  };
}
