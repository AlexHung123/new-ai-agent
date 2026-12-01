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
import { collectNoteFiles } from '@/lib/knowledge/notes';
import { useRightPanel } from './RightPanelContext';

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

function TreeRows({
  node,
  library,
  activePins,
  collapsed,
  onToggle,
  onSelectFolder,
  onOpenFile,
}: {
  node: KnowledgeTreeNode;
  library: KnowledgeLibrary;
  activePins: Set<string>;
  collapsed: Record<string, boolean>;
  onToggle: (key: string) => void;
  onSelectFolder: (library: KnowledgeLibrary, path: string) => void;
  onOpenFile: (id: string, label: string) => void;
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
  const { privateTree, publicTree, error, loading, loadedLibraries } =
    useKnowledgeTree({ library });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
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
        />
      )}
    </div>
  );
}
