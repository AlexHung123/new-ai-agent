import { getAuthHeaders } from '@/lib/utils/auth';
import { deleteKnowledgeNode } from '@/lib/knowledge/deleteNode';
import { uploadKnowledgeFile } from '@/lib/knowledge/uploadFile';
import type { KnowledgeLibrary } from '@/lib/knowledge/library';
import type { KnowledgeTreeNode } from '@/lib/knowledge/types';
import { isSafeRelativePath } from '@/lib/knowledge/paths';

export async function renameKnowledgeFile(input: {
  node: KnowledgeTreeNode;
  library: KnowledgeLibrary;
  nextPath: string;
  headers?: HeadersInit;
}): Promise<{ ok: boolean; message?: string }> {
  const fileId = input.node.file?.id;
  if (!fileId) {
    return { ok: false, message: 'This file cannot be renamed yet.' };
  }
  if (!isSafeRelativePath(input.nextPath)) {
    return { ok: false, message: 'That name is not valid.' };
  }
  const headers = input.headers ?? getAuthHeaders();
  const contentUrl = `/itms/ai/api/knowledge/files/${encodeURIComponent(fileId)}/content`;
  let res = await fetch(`${contentUrl}?tree=inbox`, { headers });
  if (!res.ok) {
    res = await fetch(`${contentUrl}?tree=markdown`, { headers });
  }
  if (!res.ok) {
    return { ok: false, message: 'Could not read the original file.' };
  }
  const blob = await res.blob();
  const filename = input.nextPath.split('/').filter(Boolean).pop() || 'file';
  const file = new File([blob], filename, {
    type: blob.type || 'application/octet-stream',
  });
  const uploaded = await uploadKnowledgeFile({
    url: '/itms/ai/api/knowledge/files',
    file,
    relativePath: input.nextPath,
    library: input.library,
    headers,
  });
  if (!uploaded.ok) {
    return {
      ok: false,
      message:
        typeof uploaded.body.message === 'string'
          ? uploaded.body.message
          : 'Could not save the renamed file.',
    };
  }
  const deleted = await deleteKnowledgeNode({
    node: input.node,
    library: input.library,
    headers,
  });
  if (!deleted.ok) {
    return {
      ok: false,
      message:
        deleted.message ||
        'The file was copied, but the original could not be removed.',
    };
  }
  return { ok: true };
}
