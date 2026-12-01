import { isStructuredKnowledgeNode, nodeAtPath } from '@/lib/knowledge/tree';
import {
  formatKnowledgePin,
  pathHasPublicSfcSegment,
  pathHasStudioSegment,
} from '@/lib/knowledge/library';
import { isNotePath } from '@/lib/knowledge/notes';
import type { KnowledgeTreeNode } from '@/lib/knowledge/types';
import type { StudioPin } from './types';

export type CustomiseSourceKind = 'pdf' | 'note' | 'file' | 'folder';

export type CustomiseSource = {
  key: string;
  pin: StudioPin;
  label: string;
  kind: CustomiseSourceKind;
};

export function normalizeCustomisePath(path: string | null | undefined): string {
  return (path || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function hasDroppedSegment(library: StudioPin['library'], ...paths: string[]): boolean {
  return paths.some((path) => {
    if (pathHasStudioSegment(path)) return true;
    return library === 'public' && pathHasPublicSfcSegment(path);
  });
}

function nodeFileName(node: KnowledgeTreeNode): string {
  return (
    node.file?.original_filename ||
    node.name ||
    normalizeCustomisePath(node.path).split('/').filter(Boolean).pop() ||
    'Source'
  );
}

function pinPathFor(node: KnowledgeTreeNode): string {
  return normalizeCustomisePath(
    node.path || node.file?.inbox_relpath || node.file?.markdown_relpath || node.name,
  );
}

export function customiseSourceKind(node: KnowledgeTreeNode): CustomiseSourceKind {
  const path = pinPathFor(node);
  const name = nodeFileName(node);
  const contentType = node.file?.content_type || '';
  if (isNotePath(path) || isNotePath(node.file?.markdown_relpath)) return 'note';
  if (
    contentType.toLowerCase().includes('pdf') ||
    /\.pdf$/i.test(name) ||
    /\.pdf$/i.test(path)
  ) {
    return 'pdf';
  }
  if (node.type === 'dir' && !isStructuredKnowledgeNode(node)) return 'folder';
  return 'file';
}

function nodeMatchesPath(node: KnowledgeTreeNode, path: string): boolean {
  const target = normalizeCustomisePath(path);
  if (!target) return false;
  const nodePath = normalizeCustomisePath(node.path);
  const inbox = normalizeCustomisePath(node.file?.inbox_relpath);
  const markdown = normalizeCustomisePath(node.file?.markdown_relpath);
  if (target === nodePath || target === inbox || target === markdown) return true;
  const pinName = target.split('/').filter(Boolean).pop() || '';
  return Boolean(
    pinName &&
      node.name === pinName &&
      (nodePath === pinName || nodePath.endsWith(`/${pinName}`)),
  );
}

export function findTreeNodeForPin(
  root: KnowledgeTreeNode | null | undefined,
  path: string,
): KnowledgeTreeNode | null {
  if (!root) return null;
  const target = normalizeCustomisePath(path);
  if (!target) return root;
  const direct = nodeAtPath(root, target);
  if (direct) return direct;
  const walk = (node: KnowledgeTreeNode): KnowledgeTreeNode | null => {
    if (nodeMatchesPath(node, target)) return node;
    for (const child of node.children || []) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  return walk(root);
}

function collectPackedFiles(node: KnowledgeTreeNode, out: KnowledgeTreeNode[]): void {
  if (node.type === 'file') {
    out.push(node);
    return;
  }
  if (isStructuredKnowledgeNode(node)) {
    out.push(node);
    return;
  }
  for (const child of node.children || []) collectPackedFiles(child, out);
}

function fallbackSource(pin: StudioPin): CustomiseSource {
  const path = normalizeCustomisePath(pin.path);
  const label = path.split('/').filter(Boolean).pop() || path || pin.library;
  const kind: CustomiseSourceKind =
    isNotePath(path) ? 'note' : /\.pdf$/i.test(path) ? 'pdf' : path.includes('.') ? 'file' : 'folder';
  return {
    key: formatKnowledgePin({ library: pin.library, path }),
    pin: { library: pin.library, path },
    label,
    kind,
  };
}

function sourceFromNode(
  library: StudioPin['library'],
  node: KnowledgeTreeNode,
): CustomiseSource | null {
  const path = pinPathFor(node);
  if (!path || hasDroppedSegment(library, path, node.file?.markdown_relpath || '')) {
    return null;
  }
  return {
    key: formatKnowledgePin({ library, path }),
    pin: { library, path },
    label: nodeFileName(node),
    kind: customiseSourceKind(node),
  };
}

export function expandCustomiseSources(
  pins: StudioPin[],
  trees: {
    private?: KnowledgeTreeNode | null;
    public?: KnowledgeTreeNode | null;
  },
): CustomiseSource[] {
  const out: CustomiseSource[] = [];
  const seen = new Set<string>();
  const push = (source: CustomiseSource | null) => {
    if (!source || seen.has(source.key)) return;
    seen.add(source.key);
    out.push(source);
  };

  for (const pin of pins) {
    const library = pin.library === 'public' ? 'public' : 'private';
    const path = normalizeCustomisePath(pin.path);
    if (hasDroppedSegment(library, path)) continue;
    const root = library === 'public' ? trees.public : trees.private;
    const node = findTreeNodeForPin(root, path);
    if (!node) {
      push(fallbackSource({ library, path }));
      continue;
    }
    if (node.type === 'file' || isStructuredKnowledgeNode(node)) {
      push(sourceFromNode(library, node) || fallbackSource({ library, path }));
      continue;
    }
    const files: KnowledgeTreeNode[] = [];
    collectPackedFiles(node, files);
    const sources = files
      .map((file) => sourceFromNode(library, file))
      .filter((item): item is CustomiseSource => Boolean(item));
    if (sources.length === 0) {
      push(fallbackSource({ library, path: pinPathFor(node) || path }));
      continue;
    }
    for (const source of sources) push(source);
  }
  return out;
}

export function retainCustomiseSourceKeys(
  current: string[],
  nextKeys: string[],
): string[] {
  if (nextKeys.length === 0) return [];
  const allowed = new Set(nextKeys);
  const kept = current.filter((key) => allowed.has(key));
  return kept.length > 0 ? kept : nextKeys;
}
