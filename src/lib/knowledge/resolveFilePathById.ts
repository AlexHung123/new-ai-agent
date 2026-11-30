import { NextResponse } from 'next/server';
import { getTree } from './dochubClient';
import { isHiddenPrivateFolder, type KnowledgeLibrary } from './library';
import { flattenKnowledgeNodes } from './tree';
import type { KnowledgeTreeNode } from './types';

export function isReservedStudioPath(path: string): boolean {
  return isHiddenPrivateFolder(path);
}

export function reservedStudioResponse() {
  return NextResponse.json(
    { error: 'reserved', message: 'That folder name is reserved.' },
    { status: 400 },
  );
}

function filePathFromNode(node: KnowledgeTreeNode): string {
  if (typeof node.path === 'string' && node.path) return node.path;
  const file = node.file;
  if (!file) return '';
  if (typeof file.inbox_relpath === 'string' && file.inbox_relpath) {
    return file.inbox_relpath;
  }
  if (typeof file.markdown_relpath === 'string' && file.markdown_relpath) {
    return file.markdown_relpath;
  }
  return '';
}

function findFileNode(
  tree: KnowledgeTreeNode | undefined,
  fileId: string,
): KnowledgeTreeNode | null {
  if (!tree) return null;
  for (const node of flattenKnowledgeNodes(tree)) {
    if (node.type === 'file' && node.file?.id === fileId) return node;
  }
  return null;
}

export async function resolveFilePathById(
  userId: string,
  fileId: string,
  deps?: { getTree?: typeof getTree },
): Promise<{ library: KnowledgeLibrary; path: string } | null> {
  const load = deps?.getTree ?? getTree;
  const libraries: KnowledgeLibrary[] = ['private', 'public'];
  let firstError: unknown;
  for (const library of libraries) {
    try {
      const result = await load(userId, { library });
      const node = findFileNode(result?.tree, fileId);
      if (!node) continue;
      const path = filePathFromNode(node);
      if (!path) continue;
      return { library, path };
    } catch (error) {
      if (firstError === undefined) firstError = error;
    }
  }
  if (firstError !== undefined) {
    throw firstError instanceof Error
      ? firstError
      : new Error('Knowledge service is unavailable.');
  }
  return null;
}
