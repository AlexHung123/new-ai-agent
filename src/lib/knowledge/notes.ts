import type { KnowledgeTreeNode } from './types';

export const NOTES_FOLDER = 'notes';
export const KNOWLEDGE_TREE_RELOAD_EVENT = 'knowledge-tree-reload';

export function isNotePath(path: string | null | undefined): boolean {
  const value = (path || '').replace(/^\/+/, '');
  return value === NOTES_FOLDER || value.startsWith(`${NOTES_FOLDER}/`);
}

export function noteSlug(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[\\/]+/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return slug || 'note';
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    const key = entity.toLowerCase();
    if (key.startsWith('#x')) {
      const code = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (key.startsWith('#')) {
      const code = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITIES[key] ?? match;
  });
}

function stripMarkup(content: string): string {
  return content
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(
      /<\/?(?:br|p|div|h[1-6]|li|tr|section|article|header|blockquote|pre)(?:\s[^>]*)?\/?>/gi,
      '\n',
    )
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n');
}

function headingText(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function isBoilerplateLine(line: string): boolean {
  const value = line.replace(/[。．.!?！？]+$/g, '').trim();
  if (!value) return true;
  if (value.includes('AI生成的回覆可能不準確')) return true;
  if (
    /^(i['’]ll|i will|i['’]m going to|let me( just)?)\s+(start by\s+)?(read|open|check|review|look at)\b/i.test(
      value,
    )
  ) {
    return true;
  }
  if (/^summary(\s*\(\s*~?\d+\s*words\s*\))?$/i.test(value)) return true;
  if (/^retrieved:?$/i.test(value)) return true;
  return false;
}

function firstHeading(content: string): string | null {
  const matches: { index: number; text: string }[] = [];
  for (const match of content.matchAll(/^\s{0,3}#{1,6}\s+(.+)$/gm)) {
    const text = headingText(match[1].replace(/\s+#+$/, ''));
    if (text) matches.push({ index: match.index ?? 0, text });
  }
  for (const match of content.matchAll(/<h[1-6](?:\s[^>]*)?>([\s\S]*?)<\/h[1-6]>/gi)) {
    const text = headingText(match[1]);
    if (text) matches.push({ index: match.index ?? 0, text });
  }
  matches.sort((a, b) => a.index - b.index);
  return matches.find((item) => !isBoilerplateLine(item.text))?.text ?? null;
}

export function noteTitleFromContent(content: string): string {
  const withoutThink = content
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/AI生成的回覆可能不準確，使用前請仔細核實。?/g, '');
  const heading = firstHeading(withoutThink);
  if (heading) return heading.slice(0, 80);
  const line =
    decodeEntities(stripMarkup(withoutThink))
      .split(/\r?\n/)
      .map((item) => item.replace(/^#+\s*/, '').trim())
      .find((item) => item && !isBoilerplateLine(item)) || 'Note';
  return line.slice(0, 80);
}

export function noteRelativePath(title: string, now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${NOTES_FOLDER}/${year}-${month}-${day}-${noteSlug(title)}.md`;
}

export function collectNoteFiles(tree: KnowledgeTreeNode | null | undefined): KnowledgeTreeNode[] {
  const out: KnowledgeTreeNode[] = [];
  const walk = (node: KnowledgeTreeNode) => {
    if (node.type === 'file' && isNotePath(node.path)) out.push(node);
    for (const child of node.children || []) walk(child);
  };
  if (tree) walk(tree);
  return out;
}

export function dispatchKnowledgeTreeReload(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(KNOWLEDGE_TREE_RELOAD_EVENT));
}
