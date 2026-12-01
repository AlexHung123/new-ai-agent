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

export function noteTitleFromContent(content: string): string {
  const cleaned = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const line =
    cleaned
      .split(/\r?\n/)
      .map((item) => item.replace(/^#+\s*/, '').trim())
      .find(Boolean) || 'Note';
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
