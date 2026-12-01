'use client';

import {
  formatKnowledgeDateTime,
  formatStorageBytes,
} from '@/lib/knowledge/storage';
import { parseLabel } from '@/lib/knowledge/taskStatus';
import { knowledgeFolderDisplayName } from '@/lib/knowledge/folderDisplayName';
import {
  isStructuredKnowledgeNode,
  resolveSearchHitDisplay,
} from '@/lib/knowledge/tree';
import type {
  KnowledgeFileMeta,
  KnowledgeSearchHit,
  KnowledgeTask,
  KnowledgeTreeNode,
} from '@/lib/knowledge/types';
import {
  uploadParseLabel,
  type KnowledgeUploadItem,
} from '@/lib/knowledge/uploadFile';

function parseClass(label: ReturnType<typeof parseLabel> | string): string {
  if (label === 'Failed') return 'knowledge-parse is-failed';
  if (label === 'done') return 'knowledge-parse is-done';
  if (label === 'Uploading' || /%$/.test(label)) {
    return 'knowledge-parse is-uploading';
  }
  return 'knowledge-parse';
}

function DeleteButton({
  item,
  canDelete,
  deletingPath,
  onDelete,
}: {
  item: KnowledgeTreeNode;
  canDelete: boolean;
  deletingPath: string | null;
  onDelete: (node: KnowledgeTreeNode) => void;
}) {
  if (!canDelete) return null;
  return (
    <button
      type="button"
      className="knowledge-action"
      disabled={deletingPath === item.path}
      onClick={() => onDelete(item)}
    >
      Delete
    </button>
  );
}

export default function KnowledgeListing({
  items,
  hits,
  searching,
  tree,
  tasks,
  onOpenDir,
  onOpenStructured,
  onOpenFile,
  onOpenHit,
  onDownload,
  onDelete,
  onDropFiles,
  uploads = [],
  canDelete = false,
  deletingPath = null,
}: {
  items: KnowledgeTreeNode[];
  hits: KnowledgeSearchHit[] | null;
  searching: boolean;
  tree: KnowledgeTreeNode;
  tasks: Record<string, KnowledgeTask>;
  onOpenDir: (path: string) => void;
  onOpenStructured: (path: string) => void;
  onOpenFile: (id: string, name?: string, path?: string) => void;
  onOpenHit: (hit: KnowledgeSearchHit) => void;
  onDownload: (file: KnowledgeFileMeta) => void;
  onDelete: (node: KnowledgeTreeNode) => void;
  onDropFiles: (files: FileList) => void;
  uploads?: KnowledgeUploadItem[];
  canDelete?: boolean;
  deletingPath?: string | null;
}) {
  return (
    <div
      className="knowledge-listing"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (event.dataTransfer.files?.length)
          onDropFiles(event.dataTransfer.files);
      }}
    >
      {searching && hits ? (
        hits.length === 0 ? (
          <p className="knowledge-empty">No matching files.</p>
        ) : (
          <div className="knowledge-files-table-wrap">
            <table className="knowledge-files-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Upload date</th>
                  <th>Parse</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {hits.map((hit, index) => {
                  const resolved = resolveSearchHitDisplay(tree, hit);
                  const meta = resolved.file;
                  const taskId = meta?.task_id;
                  const label = meta
                    ? parseLabel(taskId ? tasks[taskId] : null)
                    : null;
                  return (
                    <tr key={`${hit.file}-${index}`}>
                      <td>
                        <button
                          type="button"
                          className="knowledge-hit"
                          data-hit-file={hit.file}
                          onClick={() => onOpenHit(hit)}
                        >
                          <strong>{resolved.title}</strong>
                          {meta ? (
                            <span className="knowledge-file-sub">
                              {formatStorageBytes(meta.size_bytes)}
                            </span>
                          ) : null}
                          {hit.snippet ? <span>{hit.snippet}</span> : null}
                        </button>
                      </td>
                      <td>
                        {meta ? formatKnowledgeDateTime(meta.created_at) : '—'}
                      </td>
                      <td>
                        {label ? (
                          <span
                            className={parseClass(label)}
                            title={
                              label === 'Failed'
                                ? tasks[taskId || '']?.last_error || undefined
                                : undefined
                            }
                          >
                            {label}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="knowledge-action"
                          onClick={() => onOpenHit(hit)}
                        >
                          Preview
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : items.length === 0 && uploads.length === 0 ? (
        <p className="knowledge-empty">Create a folder or drop files here.</p>
      ) : (
        <div className="knowledge-files-table-wrap">
          <table className="knowledge-files-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Upload date</th>
                <th>Parse</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((upload) => {
                const label = uploadParseLabel(upload.progress, upload.status);
                return (
                  <tr
                    key={upload.id}
                    className="knowledge-upload-row"
                    aria-busy="true"
                  >
                    <td>
                      <div className="knowledge-file-name">
                        <span className="knowledge-file-name-row">
                          <span>{upload.name}</span>
                        </span>
                        <span className="knowledge-file-sub">
                          {formatStorageBytes(upload.sizeBytes)}
                        </span>
                      </div>
                    </td>
                    <td>—</td>
                    <td>
                      <span className={parseClass(label)} aria-live="polite">
                        {label}
                      </span>
                    </td>
                    <td />
                  </tr>
                );
              })}
              {items.map((item) => {
                const structured = isStructuredKnowledgeNode(item);
                const itemLabel =
                  item.type === 'dir'
                    ? knowledgeFolderDisplayName(item.path, item.name)
                    : item.name;
                const taskId = item.file?.task_id;
                const label =
                  item.type === 'file'
                    ? parseLabel(taskId ? tasks[taskId] : null)
                    : null;
                return (
                  <tr key={item.path}>
                    <td>
                      <button
                        type="button"
                        className="knowledge-file-name"
                        onClick={() => {
                          if (structured) {
                            onOpenStructured(item.path);
                            return;
                          }
                          if (item.type === 'dir') {
                            onOpenDir(item.path);
                            return;
                          }
                          if (item.file)
                            onOpenFile(item.file.id, item.name, item.path);
                        }}
                      >
                        <span className="knowledge-file-name-row">
                          {structured ? (
                            <span
                              className="knowledge-file-doc-icon"
                              aria-hidden
                            >
                              📄
                            </span>
                          ) : item.type === 'dir' ? (
                            <span aria-hidden>📁</span>
                          ) : null}
                          <span title={itemLabel}>{itemLabel}</span>
                          {structured ? (
                            <span className="knowledge-structured-badge">
                              Structured
                            </span>
                          ) : null}
                        </span>
                        {item.file ? (
                          <span className="knowledge-file-sub">
                            {formatStorageBytes(item.file.size_bytes)}
                          </span>
                        ) : structured ? (
                          <span className="knowledge-file-sub">
                            Bound document
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td>
                      {item.type === 'file'
                        ? formatKnowledgeDateTime(item.file?.created_at)
                        : '—'}
                    </td>
                    <td>
                      {label ? (
                        <span
                          className={parseClass(label)}
                          title={
                            label === 'Failed'
                              ? tasks[taskId || '']?.last_error || undefined
                              : undefined
                          }
                        >
                          {label}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      {structured ? (
                        <div className="knowledge-actions">
                          <button
                            type="button"
                            className="knowledge-action"
                            onClick={() => onOpenStructured(item.path)}
                          >
                            Preview
                          </button>
                          <DeleteButton
                            item={item}
                            canDelete={canDelete}
                            deletingPath={deletingPath}
                            onDelete={onDelete}
                          />
                        </div>
                      ) : item.file ? (
                        <div className="knowledge-actions">
                          <button
                            type="button"
                            className="knowledge-action"
                            onClick={() =>
                              onOpenFile(item.file!.id, item.name, item.path)
                            }
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            className="knowledge-action"
                            onClick={() => onDownload(item.file!)}
                          >
                            Download
                          </button>
                          <DeleteButton
                            item={item}
                            canDelete={canDelete}
                            deletingPath={deletingPath}
                            onDelete={onDelete}
                          />
                        </div>
                      ) : canDelete ? (
                        <div className="knowledge-actions">
                          <DeleteButton
                            item={item}
                            canDelete={canDelete}
                            deletingPath={deletingPath}
                            onDelete={onDelete}
                          />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
