import { isStudioEnabled } from '@/lib/studio/config';
import {
  getWritingTurnContext,
  writingTurnScopes,
  writingScopeLabel,
  type WritingTurnContext,
} from '../runtime/writingTurnContext';
import { currentPinnedLabels, pinChangeWarning } from './writingPinChange';

export const WRITING_KNOWLEDGE_TOOLS = ['search', 'read', 'list'] as const;
export const WRITING_POSTER_TOOLS = ['read_skill', 'poster_save'] as const;
export const WRITING_STUDIO_TOOLS = ['create_studio_artifact'] as const;

export type WritingTurnToolName =
  | (typeof WRITING_KNOWLEDGE_TOOLS)[number]
  | (typeof WRITING_POSTER_TOOLS)[number]
  | (typeof WRITING_STUDIO_TOOLS)[number];

export function writingToolsForTurn(
  ctx: WritingTurnContext | undefined = getWritingTurnContext(),
): WritingTurnToolName[] {
  if (!ctx) return [];
  const scopes = writingTurnScopes(ctx);
  const tools: WritingTurnToolName[] =
    scopes.length === 0 && !ctx.mentionedDocuments.length
      ? [...WRITING_POSTER_TOOLS]
      : [...WRITING_KNOWLEDGE_TOOLS, ...WRITING_POSTER_TOOLS];
  if (isStudioEnabled() && scopes.length > 0) tools.push(...WRITING_STUDIO_TOOLS);
  return tools;
}

const KNOWLEDGE_TOOL_GUIDE =
  'Use list to see files in a pinned or @-mentioned folder. Use search then read for document contents. One search covers all pinned folders. Prefer reading several paths in one read. A bare query uses keyword search; pass query as an array for independent keywords, or searches / mode query/vsearch for one hybrid or semantic intent. If embeddings are not ready or hybrid search fails, the host retries keyword search and may return fallback.reason. Do not repeat the same keyword search.';

export function buildWritingUserPrompt(
  userMessage: string,
  ctx: WritingTurnContext | undefined = getWritingTurnContext(),
  opts?: { previousPins?: string[] | null },
): string {
  const question = `[User request]\n${userMessage}`;
  if (!ctx) return question;
  const blocks: string[] = [];
  const scopes = writingTurnScopes(ctx);
  if (ctx.libraryAvailable === false) {
    blocks.push(
      `[Knowledge library]\n${ctx.libraryError || 'Knowledge service is unavailable. Knowledge tools will fail; do not retry search or read. Tell the user the knowledge library is unreachable.'}\n`,
    );
  }
  if (scopes.length === 1) {
    const scope = scopes[0];
    blocks.push(`[Pinned folder]\n${writingScopeLabel(scope)}\n`);
  } else if (scopes.length > 1) {
    const lines = scopes
      .map((scope) => `- ${writingScopeLabel(scope)}`)
      .join('\n');
    blocks.push(
      `[Pinned folders]\n${lines}\n${KNOWLEDGE_TOOL_GUIDE} Each hit is labeled with its source folder.\n`,
    );
  }
  const change = pinChangeWarning(
    opts?.previousPins,
    currentPinnedLabels(ctx),
  );
  if (change) {
    blocks.push(`${change}\n`);
  }
  if (scopes.length > 0 || ctx.mentionedDocuments.length > 0) {
    if (scopes.length <= 1) {
      blocks.push(`[Knowledge tools]\n${KNOWLEDGE_TOOL_GUIDE}\n`);
    }
  }
  if (ctx.contexts?.length) {
    const lines = ctx.contexts
      .map((item) => `- ${item.path || '/'}: ${item.text}`)
      .join('\n');
    blocks.push(
      `[Collection context]\nUse these folder descriptions when choosing files to search or read.\n${lines}\n`,
    );
  }
  if (ctx.index && ctx.index.semantic_search_ready === false) {
    blocks.push(
      `[Index status]\n${ctx.index.hint || 'Embeddings are not ready. Use keyword search (lex or mode=search) instead of vsearch, vec, hyde, or mode=query.'} The host will automatically fall back to keyword search if a hybrid or semantic search is requested.\n`,
    );
  }
  if (ctx.mentionedDocuments.length) {
    const lines = ctx.mentionedDocuments
      .map((doc) => {
        const lib = doc.library === 'public' ? 'public' : 'private';
        return `- \`${lib}:${doc.markdownRelpath || doc.path}\` — ${doc.name}`;
      })
      .join('\n');
    blocks.push(
      `[Mentioned documents]\nThe user pinned or @-mentioned these files. After search, read them (and the search hits) in one read when possible. Do not invent quotes from snippets.\n${lines}\n`,
    );
  }
  return blocks.length ? `${blocks.join('\n')}\n${question}` : question;
}
