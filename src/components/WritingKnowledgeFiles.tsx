'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Eye,
  FileText,
  Folder,
  FolderOpen,
} from 'lucide-react';
import { useChat } from '@/lib/hooks/useChat';
import {
  formatKnowledgePin,
  parseKnowledgePin,
  parseKnowledgePins,
  type KnowledgeLibrary,
} from '@/lib/knowledge/library';
import { readLibraryTab, writeLibraryTab } from '@/lib/knowledge/libraryTab';
import { useKnowledgeTree } from '@/lib/knowledge/useKnowledgeTree';
import KnowledgeLibraryTabs from './KnowledgeLibraryTabs';
import { knowledgeFolderDisplayName } from '@/lib/knowledge/folderDisplayName';
import { isStructuredKnowledgeNode } from '@/lib/knowledge/tree';
import type { KnowledgeTreeNode } from '@/lib/knowledge/types';
import { collectNoteFiles, dispatchKnowledgeTreeReload } from '@/lib/knowledge/notes';
import {
  canDeleteKnowledgeNode,
  deleteConfirmCopy,
  deleteKnowledgeNode,
} from '@/lib/knowledge/deleteNode';
import { currentNodeName, renameNodePath } from '@/lib/knowledge/renamePath';
import { renameKnowledgeFile } from '@/lib/knowledge/renameFile';
import { getAuthHeaders } from '@/lib/utils/auth';
import { questionLocaleFromLanguage } from '@/lib/chat/pinQuestions';
import { toast } from 'sonner';
import { useRightPanel } from './RightPanelContext';
import KnowledgeSourceMenu from './KnowledgeSourceMenu';

function dirPaths(
  node: KnowledgeTreeNode,
  library: KnowledgeLibrary,
): string[] {
  const out: string[] = [];
  for (const child of node.children || []) {
    if (child.type === 'dir') {
      if (isStructuredKnowledgeNode(child)) continue;
      const key = formatKnowledgePin({ library, path: child.path });
      out.push(key, ...dirPaths(child, library));
    }
  }
  return out;
}


function SourceCheckbox({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <input
      type="checkbox"
      className="writing-knowledge-check"
      checked={checked}
      aria-label={`Use ${label} as source`}
      title="Use as source for chat and Studio"
      onChange={() => onToggle()}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

function TreeRows({
  node,
  library,
  activePins,
  collapsed,
  onToggle,
  onSelectFolder,
  onOpenFile,
  onRename,
  onRemove,
  canWritePublic,
  renameLabel,
  removeLabel,
}: {
  node: KnowledgeTreeNode;
  library: KnowledgeLibrary;
  activePins: Set<string>;
  collapsed: Record<string, boolean>;
  onToggle: (key: string) => void;
  onSelectFolder: (library: KnowledgeLibrary, path: string) => void;
  onOpenFile: (id: string, label: string) => void;
  onRename: (node: KnowledgeTreeNode, library: KnowledgeLibrary) => void;
  onRemove: (node: KnowledgeTreeNode, library: KnowledgeLibrary) => void;
  canWritePublic: boolean;
  renameLabel: string;
  removeLabel: string;
}) {
  const children = node.children || [];
  if (children.length === 0) return null;
  return (
    <ul className="writing-knowledge-list">
      {children.map((child) => {
        const pin = formatKnowledgePin({ library, path: child.path });
        if (child.type === 'dir') {
          const structured = isStructuredKnowledgeNode(child);
          const label = knowledgeFolderDisplayName(child.path, child.name);
          const hasChildren = !structured && (child.children || []).length > 0;
          const open = hasChildren && !collapsed[pin];
          return (
            <li key={pin}>
              <div className="writing-knowledge-row">
                {hasChildren ? (
                  <button
                    type="button"
                    className="writing-knowledge-toggle"
                    aria-expanded={open}
                    aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
                    onClick={() => onToggle(pin)}
                  >
                    {open ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                  </button>
                ) : (
                  <span className="writing-knowledge-toggle-spacer" />
                )}
                <SourceCheckbox
                  label={label}
                  checked={activePins.has(pin)}
                  onToggle={() => onSelectFolder(library, child.path)}
                />
                <button
                  type="button"
                  className={`writing-knowledge-item${activePins.has(pin) ? ' is-active' : ''}`}
                  onClick={() => onSelectFolder(library, child.path)}
                  onDoubleClick={() => {
                    if (hasChildren) onToggle(pin);
                  }}
                >
                  <span
                    className={`writing-knowledge-icon ${structured ? 'is-file' : 'is-folder'}`}
                    aria-hidden
                  >
                    {structured ? (
                      <FileText size={15} />
                    ) : open ? (
                      <FolderOpen size={15} />
                    ) : (
                      <Folder size={15} />
                    )}
                  </span>
                  <span className="writing-knowledge-label" title={label}>
                    {label}
                  </span>
                  {structured ? (
                    <span className="writing-knowledge-wiki-badge">
                      Structured
                    </span>
                  ) : null}
                </button>
                <KnowledgeSourceMenu
                  label={label}
                  canRename={false}
                  canRemove={canDeleteKnowledgeNode({
                    node: child,
                    library,
                    canWritePublic,
                  })}
                  renameLabel={renameLabel}
                  removeLabel={removeLabel}
                  onRename={() => onRename(child, library)}
                  onRemove={() => onRemove(child, library)}
                />
              </div>
              {open ? (
                <TreeRows
                  node={child}
                  library={library}
                  activePins={activePins}
                  collapsed={collapsed}
                  onToggle={onToggle}
                  onSelectFolder={onSelectFolder}
                  onOpenFile={onOpenFile}
                  onRename={onRename}
                  onRemove={onRemove}
                  canWritePublic={canWritePublic}
                  renameLabel={renameLabel}
                  removeLabel={removeLabel}
                />
              ) : null}
            </li>
          );
        }
        const label = child.file?.original_filename || child.name;
        return (
          <li key={pin || child.name}>
            <div className="writing-knowledge-row">
              <span className="writing-knowledge-toggle-spacer" />
              <SourceCheckbox
                label={label}
                checked={activePins.has(pin)}
                onToggle={() => {
                  if (child.path) onSelectFolder(library, child.path);
                }}
              />
              <button
                type="button"
                className={`writing-knowledge-item${activePins.has(pin) ? ' is-active' : ''}`}
                onClick={() => {
                  if (child.path) {
                    onSelectFolder(library, child.path);
                  }
                }}
              >
                <span className="writing-knowledge-icon is-file" aria-hidden>
                  <FileText size={15} />
                </span>
                <span className="writing-knowledge-label" title={label}>
                  {label}
                </span>
              </button>
              {child.file ? (
                <button
                  type="button"
                  className="writing-knowledge-preview"
                  aria-label={`Preview ${label}`}
                  title="Preview"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenFile(
                      child.file!.id,
                      child.file!.original_filename || child.name,
                    );
                  }}
                >
                  <Eye size={14} />
                </button>
              ) : null}
              <KnowledgeSourceMenu
                label={label}
                canRename={Boolean(
                  child.file?.id &&
                    canDeleteKnowledgeNode({
                      node: child,
                      library,
                      canWritePublic,
                    }),
                )}
                canRemove={canDeleteKnowledgeNode({
                  node: child,
                  library,
                  canWritePublic,
                })}
                renameLabel={renameLabel}
                removeLabel={removeLabel}
                onRename={() => onRename(child, library)}
                onRemove={() => onRemove(child, library)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function WritingKnowledgeFiles() {
  const { knowledgeFolder, setKnowledgeFolder, toggleKnowledgePin } = useChat();
  const { openKnowledgeFile, studioAvailable, openStudioTab } = useRightPanel();
  const [library, setLibrary] = useState<KnowledgeLibrary>(() =>
    readLibraryTab(),
  );
  const { privateTree, publicTree, error, loading, loadedLibraries, canWritePublic } =
    useKnowledgeTree({ library });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renameTarget, setRenameTarget] = useState<{
    node: KnowledgeTreeNode;
    library: KnowledgeLibrary;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const zh =
    questionLocaleFromLanguage(
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    ) === 'zh-Hant';
  const renameLabel = zh ? '重新命名' : 'Rename';
  const removeLabel = zh ? '移除' : 'Remove';
  const lastPinRef = useRef(knowledgeFolder);
  const activePins = new Set(
    parseKnowledgePins(knowledgeFolder).map((pin) => formatKnowledgePin(pin)),
  );
  const activeTree = library === 'public' ? publicTree : privateTree;
  const empty =
    library === 'public'
      ? 'Shared policy folders will appear here.'
      : 'Upload documents on Knowledge.';
  const noteFiles = library === 'private' ? collectNoteFiles(privateTree) : [];

  useEffect(() => {
    if (lastPinRef.current === knowledgeFolder) return;
    lastPinRef.current = knowledgeFolder;
    const pins = parseKnowledgePins(knowledgeFolder);
    const pin = pins[pins.length - 1] || parseKnowledgePin(knowledgeFolder);
    if (pin?.path) {
      setLibrary(pin.library);
      writeLibraryTab(pin.library);
    }
  }, [knowledgeFolder]);

  const onSelectTab = (next: KnowledgeLibrary) => {
    setLibrary(next);
    writeLibraryTab(next);
  };

  const onToggle = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const onSelectFolder = (nextLibrary: KnowledgeLibrary, path: string) => {
    const next = formatKnowledgePin({ library: nextLibrary, path });
    toggleKnowledgePin(next);
  };

  const onRenameSource = (node: KnowledgeTreeNode, nextLibrary: KnowledgeLibrary) => {
    if (node.type !== 'file' || !node.file?.id) {
      toast.error(
        zh
          ? '資料夾重新命名尚未支援，請先用 Knowledge 頁處理。'
          : 'Folder rename is not available here yet. Use the Knowledge page.',
      );
      return;
    }
    setRenameValue(currentNodeName(node.path) || node.name);
    setRenameTarget({ node, library: nextLibrary, name: node.name });
  };

  const onRemoveSource = async (
    node: KnowledgeTreeNode,
    nextLibrary: KnowledgeLibrary,
  ) => {
    if (!canDeleteKnowledgeNode({ node, library: nextLibrary, canWritePublic })) {
      toast.error(zh ? '沒有權限移除這個來源。' : 'You cannot remove this source.');
      return;
    }
    if (!window.confirm(deleteConfirmCopy(node))) return;
    const result = await deleteKnowledgeNode({
      node,
      library: nextLibrary,
      headers: getAuthHeaders(),
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const pin = formatKnowledgePin({ library: nextLibrary, path: node.path });
    if (activePins.has(pin)) toggleKnowledgePin(pin);
    dispatchKnowledgeTreeReload();
  };

  const submitRename = async () => {
    if (!renameTarget) return;
    const nextPath = renameNodePath(renameTarget.node.path, renameValue);
    if (!nextPath) {
      toast.error(zh ? '名稱無效。' : 'That name is not valid.');
      return;
    }
    if (nextPath === renameTarget.node.path) {
      setRenameTarget(null);
      return;
    }
    setRenameBusy(true);
    try {
      const result = await renameKnowledgeFile({
        node: renameTarget.node,
        library: renameTarget.library,
        nextPath,
        headers: getAuthHeaders(),
      });
      if (!result.ok) {
        toast.error(result.message || (zh ? '無法重新命名。' : 'Could not rename this file.'));
        return;
      }
      const oldPin = formatKnowledgePin({
        library: renameTarget.library,
        path: renameTarget.node.path,
      });
      const nextPin = formatKnowledgePin({
        library: renameTarget.library,
        path: nextPath,
      });
      if (activePins.has(oldPin)) {
        toggleKnowledgePin(oldPin);
        if (!activePins.has(nextPin)) toggleKnowledgePin(nextPin);
      }
      dispatchKnowledgeTreeReload();
      setRenameTarget(null);
    } finally {
      setRenameBusy(false);
    }
  };

  const visibleDirKeys = dirPaths(activeTree, library);
  const showLoading = !loadedLibraries[library] && (loading || !error);

  return (
    <div className="writing-knowledge-files">
      <div className="writing-knowledge-files-header">
        <button type="button" onClick={() => setKnowledgeFolder('')}>
          FILES
        </button>
        {studioAvailable ? (
          <button
            type="button"
            aria-label="Open Studio"
            onClick={() => openStudioTab({ reason: 'user' })}
          >
            Studio
          </button>
        ) : null}
        <div className="writing-knowledge-tree-actions">
          <button
            type="button"
            aria-label="Expand all folders"
            title="Expand all"
            onClick={() => setCollapsed({})}
          >
            <ChevronsDown size={14} />
          </button>
          <button
            type="button"
            aria-label="Collapse all folders"
            title="Collapse all"
            onClick={() =>
              setCollapsed(
                Object.fromEntries(visibleDirKeys.map((path) => [path, true])),
              )
            }
          >
            <ChevronsUp size={14} />
          </button>
        </div>
      </div>
      <KnowledgeLibraryTabs value={library} onChange={onSelectTab} />
      {noteFiles.length ? (
        <div className="writing-knowledge-notes">
          <p className="writing-knowledge-notes-heading">Notes</p>
          <ul className="writing-knowledge-list">
            {noteFiles.map((note) => {
              const pin = formatKnowledgePin({ library: 'private', path: note.path });
              const label = note.file?.original_filename || note.name;
              const pinned = activePins.has(pin);
              return (
                <li key={pin}>
                  <div className="writing-knowledge-row">
                    <SourceCheckbox
                      label={label}
                      checked={pinned}
                      onToggle={() => onSelectFolder('private', note.path)}
                    />
                    <button
                      type="button"
                      className={`writing-knowledge-item${pinned ? ' is-active' : ''}`}
                      onClick={() => onSelectFolder('private', note.path)}
                    >
                      <span className="writing-knowledge-icon is-file" aria-hidden>
                        <FileText size={15} />
                      </span>
                      <span className="writing-knowledge-label" title={label}>
                        {label}
                      </span>
                    </button>
                    {note.file ? (
                      <button
                        type="button"
                        className="writing-knowledge-preview"
                        aria-label={`Preview ${label}`}
                        title="Preview"
                        onClick={(event) => {
                          event.stopPropagation();
                          openKnowledgeFile(
                            note.file!.id,
                            note.file!.original_filename || note.name,
                          );
                        }}
                      >
                        <Eye size={14} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="writing-knowledge-promote"
                      aria-label={pinned ? `${label} is a source` : `Use ${label} as source`}
                      title={pinned ? 'Pinned as source' : 'Use as source'}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (!pinned) onSelectFolder('private', note.path);
                      }}
                    >
                      {pinned ? 'Source' : 'Use as source'}
                    </button>
                    <KnowledgeSourceMenu
                      label={label}
                      canRename={Boolean(note.file?.id)}
                      canRemove={canDeleteKnowledgeNode({
                        node: note,
                        library: 'private',
                        canWritePublic,
                      })}
                      renameLabel={renameLabel}
                      removeLabel={removeLabel}
                      onRename={() => onRenameSource(note, 'private')}
                      onRemove={() => void onRemoveSource(note, 'private')}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {error && !loadedLibraries[library] ? (
        <p className="writing-knowledge-error">{error}</p>
      ) : null}
      {showLoading ? (
        <p className="writing-knowledge-empty">Loading files…</p>
      ) : (activeTree.children || []).length === 0 ? (
        <p className="writing-knowledge-empty">{empty}</p>
      ) : (
        <TreeRows
          node={activeTree}
          library={library}
          activePins={activePins}
          collapsed={collapsed}
          onToggle={onToggle}
          onSelectFolder={onSelectFolder}
          onOpenFile={openKnowledgeFile}
          onRename={onRenameSource}
          onRemove={(node, nextLibrary) => void onRemoveSource(node, nextLibrary)}
          canWritePublic={canWritePublic}
          renameLabel={renameLabel}
          removeLabel={removeLabel}
        />
      )}
      {renameTarget ? (
        <div
          className="writing-knowledge-rename-backdrop"
          role="presentation"
          onClick={() => {
            if (!renameBusy) setRenameTarget(null);
          }}
        >
          <form
            className="writing-knowledge-rename-dialog"
            role="dialog"
            aria-labelledby="knowledge-rename-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void submitRename();
            }}
          >
            <h2 id="knowledge-rename-title">{renameLabel}</h2>
            <input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              disabled={renameBusy}
              autoFocus
            />
            <div className="writing-knowledge-rename-actions">
              <button
                type="button"
                disabled={renameBusy}
                onClick={() => setRenameTarget(null)}
              >
                {zh ? '取消' : 'Cancel'}
              </button>
              <button type="submit" disabled={renameBusy || !renameValue.trim()}>
                {zh ? '儲存' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
