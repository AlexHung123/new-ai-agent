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

const DISCLAIMER_HTML_RE =
  /<span[^>]*>\s*AI生成的回覆可能不準確[\s\S]*?核實。?\s*<\/span>/gi;
const DISCLAIMER_TEXT_RE = /AI生成的回覆可能不準確，使用前請仔細核實。?/g;
const YAML_FRONTMATTER_RE =
  /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const YAML_KEY_RE = /^[A-Za-z0-9_-]+:\s*\S/m;
const AGENT_PREAMBLE_RE =
  /^(i['’]ll|i will|i['’]m going to|let me( just)?)\s+(start by\s+)?(read|open|check|review|look at)\b/i;

function plainLine(line: string): string {
  return decodeEntities(line.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
    .replace(/[。．.!?！？]+$/g, '')
    .trim();
}

function isAgentPreambleLine(line: string): boolean {
  const value = plainLine(line);
  if (!value) return true;
  if (value.includes('AI生成的回覆可能不準確')) return true;
  if (AGENT_PREAMBLE_RE.test(value)) return true;
  if (/^retrieved:?$/i.test(value)) return true;
  return false;
}

function isBoilerplateLine(line: string): boolean {
  const value = plainLine(line);
  if (!value) return true;
  if (isAgentPreambleLine(line)) return true;
  if (/^summary(\s*\(\s*~?\d+\s*words\s*\))?$/i.test(value)) return true;
  return false;
}

export function stripMarkdownFrontmatter(content: string): string {
  const text = String(content || '').replace(/^\uFEFF/, '');
  const match = text.match(YAML_FRONTMATTER_RE);
  if (!match) return text;
  if (!YAML_KEY_RE.test(match[1] || '')) return text;
  return text.slice(match[0].length);
}

function stripDisclaimer(content: string): string {
  return content
    .replace(DISCLAIMER_HTML_RE, '\n')
    .replace(DISCLAIMER_TEXT_RE, '');
}

export function noteBodyFromContent(content: string): string {
  const withoutThink = stripDisclaimer(
    String(content || '').replace(/<think>[\s\S]*?<\/think>/gi, ''),
  );
  const lines = withoutThink.replace(/\r\n/g, '\n').split('\n');
  let start = 0;
  while (start < lines.length && isAgentPreambleLine(lines[start] || '')) {
    start += 1;
  }
  return lines.slice(start).join('\n').trim();
}

export function markdownPreviewContent(content: string): string {
  return noteBodyFromContent(stripMarkdownFrontmatter(content));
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
  const body = noteBodyFromContent(content);
  const heading = firstHeading(body);
  if (heading) return heading.slice(0, 80);
  const line =
    decodeEntities(stripMarkup(body))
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
