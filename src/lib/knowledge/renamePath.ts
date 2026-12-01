import { isSafeRelativePath, sanitizePathSegment } from '@/lib/knowledge/paths';
import { parentKnowledgePath } from '@/lib/knowledge/tree';

/** Build a new relative path in the same parent folder. */
export function renameNodePath(
  path: string,
  newName: string,
): string | null {
  const current = (path || '').replace(/^\/+/, '').replace(/\/+$/, '');
  const name = sanitizePathSegment(newName);
  if (!current || !name) return null;
  const parent = parentKnowledgePath(current);
  const next = parent ? `${parent}/${name}` : name;
  if (next === current) return current;
  if (!isSafeRelativePath(next)) return null;
  return next;
}

export function currentNodeName(path: string): string {
  const parts = (path || '').split('/').filter(Boolean);
  return parts[parts.length - 1] || '';
}
