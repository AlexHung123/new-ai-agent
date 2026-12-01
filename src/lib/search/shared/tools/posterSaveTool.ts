import { Type } from 'typebox';
import type { AgentTool } from '@earendil-works/pi-agent-core';
import { savePosterHtml } from '@/lib/html/savePoster';
import { getWritingTurnContext } from '../runtime/writingTurnContext';
import { jsonToolResult } from '../runtime/piToolResult';

export function createPosterSaveTool(): AgentTool {
  return {
    name: 'poster_save',
    label: 'Save poster',
    description:
      'Save a self-contained HTML infographic poster and return its page href. Pass the full HTML document. Inline CSS only; no CDN, remote fonts, or remote images. After success, end the user-visible reply with a markdown link to the href.',
    parameters: Type.Object({
      html: Type.String({
        description: 'Complete self-contained HTML document for the poster',
      }),
    }),
    execute: async (_id, args) => {
      const userId = getWritingTurnContext()?.userId;
      if (!userId) {
        return jsonToolResult({
          ok: false,
          error: 'No user bound for HTML poster save',
        });
      }
      const html =
        args && typeof args === 'object' && typeof (args as { html?: unknown }).html === 'string'
          ? (args as { html: string }).html
          : '';
      const result = savePosterHtml({ userId, html });
      if (!result.ok) return jsonToolResult(result);
      return jsonToolResult({
        ok: true,
        pageId: result.pageId,
        href: result.href,
        instruction: `End the user-visible reply with a markdown link to ${result.href}`,
      });
    },
  };
}
