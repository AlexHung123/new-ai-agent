'use client';

import KnowledgeListing from '@/components/knowledge/KnowledgeListing';
import KnowledgeLoading from '@/components/knowledge/KnowledgeLoading';
import KnowledgePreview from '@/components/knowledge/KnowledgePreview';
import KnowledgeTree from '@/components/knowledge/KnowledgeTree';
import {
  KNOWLEDGE_ACCEPT,
  KNOWLEDGE_UNSUPPORTED_TYPE_MESSAGE,
  isAllowedKnowledgeFilename,
} from '@/lib/knowledge/filenames';
import {
  canDeleteKnowledgeNode,
  deleteConfirmCopy,
  deleteKnowledgeNode,
} from '@/lib/knowledge/deleteNode';
import {
  childrenAtPath,
  enclosingStructuredNode,
  fileCountInNode,
  fileTaskIds,
  isStructuredKnowledgeNode,
  nextPathAfterDelete,
  nodeAtPath,
  parentKnowledgePath,
  pathIsInsideDeleted,
  removeNodeAtPath,
  resolveSearchHitDisplay,
  structuredIndexFile,
} from '@/lib/knowledge/tree';
import {
  folderAvatarColor,
  folderInitial,
  formatStorageBytes,
  type KnowledgeStorageUsage,
} from '@/lib/knowledge/storage';
import {
  buildRelativePath,
  joinKnowledgePath,
  sanitizePathSegment,
} from '@/lib/knowledge/paths';
import { usesInboxDocumentPreview } from '@/lib/writing/fileKind';
import type {
  KnowledgeFileMeta,
  KnowledgeSearchHit,
  KnowledgeSearchMode,
  KnowledgeTask,
  KnowledgeTreeNode,
} from '@/lib/knowledge/types';
import { knowledgeFolderDisplayName } from '@/lib/knowledge/folderDisplayName';
import type { KnowledgeLibrary } from '@/lib/knowledge/library';
import { readLibraryTab, writeLibraryTab } from '@/lib/knowledge/libraryTab';
import KnowledgeLibraryTabs from '@/components/KnowledgeLibraryTabs';
import { getAuthBearerHeaders, getAuthHeaders } from '@/lib/utils/auth';
import KnowledgeCreateFolderDialog from '@/components/KnowledgeCreateFolderDialog';
import KnowledgeDeleteDialog from '@/components/KnowledgeDeleteDialog';
import {
  createKnowledgeUploadId,
  uploadErrorMessage,
  uploadKnowledgeFile,
  uploadTaskFromBody,
  visibleKnowledgeUploads,
  type KnowledgeUploadItem,
} from '@/lib/knowledge/uploadFile';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ChevronDown, FolderPlus, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';

const TREE_URL = '/itms/ai/api/knowledge/tree';
const FOLDERS_URL = '/itms/ai/api/knowledge/folders';
const FILES_URL = '/itms/ai/api/knowledge/files';

const EMPTY_TREE: KnowledgeTreeNode = {
  type: 'dir',
  name: '',
  path: '',
  children: [],
};

function StorageBar({ storage }: { storage: KnowledgeStorageUsage | null }) {
  if (!storage) return null;
  const tone =
    storage.remainingBytes <= 0 || storage.usageRatio >= 0.95
      ? ' knowledge-storage-bar-critical'
      : storage.usageRatio >= 0.8
        ? ' knowledge-storage-bar-warn'
        : '';
  return (
    <div className={`knowledge-storage-bar${tone}`}>
      <div className="knowledge-storage-bar-head">
        <span className="knowledge-storage-bar-label">Storage</span>
        <span className="knowledge-storage-bar-values">
          {formatStorageBytes(storage.usedBytes)} /{' '}
          {formatStorageBytes(storage.quotaBytes)}
          <span className="knowledge-storage-bar-remaining">
            · {formatStorageBytes(storage.remainingBytes)} free
          </span>
        </span>
      </div>
      <div className="knowledge-storage-track" aria-hidden>
        <div
          className="knowledge-storage-fill"
          style={{
            width: `${Math.min(100, Math.round(storage.usageRatio * 100))}%`,
          }}
        />
      </div>
      <p className="knowledge-storage-hint">
        Quota is the total for all your uploaded files combined, not a
        single-file limit.
      </p>
    </div>
  );
}

export default function KnowledgeFileManager() {
  const [privateTree, setPrivateTree] = useState<KnowledgeTreeNode>(EMPTY_TREE);
  const [publicTree, setPublicTree] = useState<KnowledgeTreeNode>(EMPTY_TREE);
  const [canWritePublic, setCanWritePublic] = useState(false);
  const [currentLibrary, setCurrentLibrary] = useState<KnowledgeLibrary>(() =>
    readLibraryTab(),
  );
  const [initialLoading, setInitialLoading] = useState(true);
  const [storage, setStorage] = useState<KnowledgeStorageUsage | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [tasks, setTasks] = useState<Record<string, KnowledgeTask>>({});
  const [searchDraft, setSearchDraft] = useState('');
  const [searchMode, setSearchMode] = useState<KnowledgeSearchMode>('search');
  const [hits, setHits] = useState<KnowledgeSearchHit[] | null>(null);
  const [previewMarkdown, setPreviewMarkdown] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<Blob | null>(null);
  const [previewFilename, setPreviewFilename] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<KnowledgeTreeNode | null>(
    null,
  );
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingRef = useRef(false);
  const startedAt = useRef<Record<string, number>>({});
  const [uploads, setUploads] = useState<KnowledgeUploadItem[]>([]);
  const pathByLibraryRef = useRef<Record<KnowledgeLibrary, string>>({
    private: '',
    public: '',
  });

  const [loadedLibraries, setLoadedLibraries] = useState<
    Record<KnowledgeLibrary, boolean>
  >({
    private: false,
    public: false,
  });
  const [libraryLoading, setLibraryLoading] = useState(false);

  const loadTree = useCallback(async (library: KnowledgeLibrary) => {
    try {
      const res = await fetch(
        `${TREE_URL}?library=${encodeURIComponent(library)}`,
        {
          headers: getAuthHeaders(),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBannerError(
          typeof body.message === 'string'
            ? body.message
            : 'Knowledge service is unavailable.',
        );
        return;
      }
      setBannerError(null);
      const nextTree =
        library === 'public'
          ? body.public?.tree || body.tree || EMPTY_TREE
          : body.private?.tree || body.tree || EMPTY_TREE;
      if (library === 'public') {
        setPublicTree(nextTree);
      } else {
        setPrivateTree(nextTree);
        const nextStorage = body.private?.storage || body.storage;
        if (nextStorage) setStorage(nextStorage);
      }
      setCanWritePublic(body.canWritePublic === true);
      setLoadedLibraries((prev) => ({ ...prev, [library]: true }));
      // Only poll parse tasks from libraries that have actually been loaded.
      const ids = fileTaskIds(nextTree);
      if (ids.length === 0) return;
      setTasks((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const id of ids) {
          if (!next[id]) {
            next[id] = {
              id,
              user_id: '',
              kind: '',
              file_id: '',
              status: 'pending',
              stage: null,
              last_error: null,
            };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    } catch {
      setBannerError('Knowledge service is unavailable.');
    } finally {
      setInitialLoading(false);
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTree(readLibraryTab());
  }, [loadTree]);

  useEffect(() => {
    const pending = Object.values(tasks).filter(
      (task) =>
        task.status !== 'succeeded' &&
        task.status !== 'failed' &&
        task.status !== 'timed_out',
    );
    if (pending.length === 0) return;
    const timer = window.setInterval(async () => {
      for (const task of pending) {
        const started = startedAt.current[task.id] || Date.now();
        startedAt.current[task.id] = started;
        if (Date.now() - started > 120_000) {
          setTasks((prev) => {
            const current = prev[task.id];
            if (
              !current ||
              current.status === 'succeeded' ||
              current.status === 'failed' ||
              current.status === 'timed_out'
            ) {
              return prev;
            }
            return {
              ...prev,
              [task.id]: { ...current, status: 'timed_out' },
            };
          });
          continue;
        }
        const res = await fetch(
          `/itms/ai/api/knowledge/tasks/${encodeURIComponent(task.id)}`,
          { headers: getAuthHeaders() },
        );
        if (!res.ok) continue;
        const body = await res.json();
        if (body.task) {
          setTasks((prev) => ({ ...prev, [body.task.id]: body.task }));
        }
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [tasks]);

  const tree = currentLibrary === 'public' ? publicTree : privateTree;
  const publicWriteBlocked = currentLibrary === 'public' && !canWritePublic;

  useEffect(() => {
    if (!currentPath) return;
    const enclosed = enclosingStructuredNode(tree, currentPath);
    if (enclosed && enclosed.path && enclosed.path !== currentPath) {
      setCurrentPath(enclosed.path);
      pathByLibraryRef.current[currentLibrary] = enclosed.path;
    }
  }, [tree, currentPath, currentLibrary]);

  const currentNode = useMemo(
    () => (currentPath ? nodeAtPath(tree, currentPath) : null),
    [tree, currentPath],
  );
  const structuredCurrent = isStructuredKnowledgeNode(currentNode);
  const listingPath = structuredCurrent
    ? parentKnowledgePath(currentPath)
    : currentPath;

  const items = useMemo(
    () => childrenAtPath(tree, listingPath),
    [tree, listingPath],
  );

  const listingItems = useMemo(() => {
    const q = searchDraft.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const name = item.name.toLowerCase();
      const display = knowledgeFolderDisplayName(
        item.path,
        item.name,
      ).toLowerCase();
      return name.includes(q) || display.includes(q);
    });
  }, [items, searchDraft]);

  const clearPreview = () => {
    setPreviewMarkdown(null);
    setPreviewFile(null);
    setPreviewFilename(null);
    setPreviewError(null);
    setPreviewTitle(null);
    setPreviewLoading(false);
    setPreviewPath(null);
  };

  const selectFolder = (
    path: string,
    library: KnowledgeLibrary = currentLibrary,
  ) => {
    const nextTree = library === 'public' ? publicTree : privateTree;
    const enclosed = path ? enclosingStructuredNode(nextTree, path) : null;
    const nextPath = enclosed ? enclosed.path : path;
    pathByLibraryRef.current[library] = nextPath;
    setCurrentLibrary(library);
    writeLibraryTab(library);
    setCurrentPath(nextPath);
    setHits(null);
    clearPreview();
  };

  const openStructured = (
    path: string,
    library: KnowledgeLibrary = currentLibrary,
  ) => {
    const nextTree = library === 'public' ? publicTree : privateTree;
    const enclosed =
      enclosingStructuredNode(nextTree, path) || nodeAtPath(nextTree, path);
    selectFolder(path, library);
    if (!enclosed || !isStructuredKnowledgeNode(enclosed)) return;
    const file = structuredIndexFile(enclosed);
    if (file) {
      void onOpenFile(
        file.id,
        knowledgeFolderDisplayName(enclosed.path, enclosed.name) ||
          file.original_filename,
        file.inbox_relpath || enclosed.path,
      );
    }
  };

  const selectLibraryTab = (library: KnowledgeLibrary) => {
    const path =
      library === currentLibrary
        ? currentPath
        : pathByLibraryRef.current[library] || '';
    selectFolder(path, library);
    if (!loadedLibraries[library]) {
      setLibraryLoading(true);
      void loadTree(library);
    }
  };

  const createFolder = async (input: {
    name: string;
    library: KnowledgeLibrary;
  }) => {
    const segment = sanitizePathSegment(input.name);
    if (!segment) throw new Error('Enter a folder name.');
    const library = listingPath ? currentLibrary : input.library;
    const path = listingPath
      ? joinKnowledgePath(listingPath, segment)
      : segment;
    const res = await fetch(FOLDERS_URL, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ path, library }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(
        typeof body.message === 'string'
          ? body.message
          : 'Could not create folder',
      );
    }
    await loadTree(library);
    selectFolder(path, library);
  };

  const uploadFiles = async (
    folderPath: string,
    list: FileList | File[],
    library: KnowledgeLibrary = currentLibrary,
  ) => {
    if (uploadingRef.current) return;
    if (library === 'public' && !canWritePublic) {
      toast.error('Public folders are read-only for this account.');
      return;
    }
    if (library === 'private' && storage && storage.remainingBytes <= 0) {
      toast.error(
        'Storage full — delete files or ask an admin to raise your quota',
      );
      return;
    }
    const accepted: File[] = [];
    for (const file of Array.from(list)) {
      if (!isAllowedKnowledgeFilename(file.name)) {
        toast.error(KNOWLEDGE_UNSUPPORTED_TYPE_MESSAGE);
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length === 0) return;

    const nextUploads: KnowledgeUploadItem[] = accepted.map((file) => ({
      id: createKnowledgeUploadId(),
      name: file.name,
      sizeBytes: file.size,
      folderPath,
      library,
      progress: null,
      status: 'uploading',
    }));
    uploadingRef.current = true;
    setUploads(nextUploads);
    const batchToastId = createKnowledgeUploadId();
    toast.loading(
      accepted.length === 1
        ? `Uploading ${accepted[0].name}…`
        : `Uploading ${accepted.length} files…`,
      { id: batchToastId },
    );

    let uploadedCount = 0;
    try {
      for (let index = 0; index < accepted.length; index += 1) {
        const file = accepted[index];
        const item = nextUploads[index];
        try {
          const result = await uploadKnowledgeFile({
            url: FILES_URL,
            file,
            relativePath: buildRelativePath(folderPath, file.name),
            library,
            headers: getAuthBearerHeaders(),
            onProgress: (percent) => {
              setUploads((prev) =>
                prev.map((upload) =>
                  upload.id === item.id
                    ? {
                        ...upload,
                        progress: percent,
                        status:
                          percent != null && percent >= 100
                            ? 'processing'
                            : 'uploading',
                      }
                    : upload,
                ),
              );
            },
          });
          if (!result.ok) {
            toast.error(uploadErrorMessage(result.body), {
              id: accepted.length === 1 ? batchToastId : item.id,
            });
            setUploads((prev) =>
              prev.filter((upload) => upload.id !== item.id),
            );
            continue;
          }
          const task = uploadTaskFromBody(result.body);
          if (task) {
            startedAt.current[task.id] = Date.now();
            setTasks((prev) => ({
              ...prev,
              [task.id]: task as KnowledgeTask,
            }));
          }
          uploadedCount += 1;
          setUploads((prev) =>
            prev.map((upload) =>
              upload.id === item.id
                ? { ...upload, progress: 100, status: 'processing' }
                : upload,
            ),
          );
          try {
            await loadTree(library);
          } catch {
            // The file is already stored; keep the Files chrome visible.
          }
          setUploads((prev) => prev.filter((upload) => upload.id !== item.id));
        } catch {
          toast.error('Could not upload this file', {
            id: accepted.length === 1 ? batchToastId : item.id,
          });
          setUploads((prev) => prev.filter((upload) => upload.id !== item.id));
        }
      }
      if (accepted.length === 1 && uploadedCount === 1) {
        toast.success(`Uploaded ${accepted[0].name}`, { id: batchToastId });
      } else if (accepted.length > 1 && uploadedCount === accepted.length) {
        toast.success(`Uploaded ${uploadedCount} files`, { id: batchToastId });
      } else if (accepted.length > 1 && uploadedCount > 0) {
        toast.success(`Uploaded ${uploadedCount} of ${accepted.length} files`, {
          id: batchToastId,
        });
      } else if (uploadedCount === 0) {
        toast.error('Could not upload this file', { id: batchToastId });
      }
    } finally {
      uploadingRef.current = false;
      setUploads([]);
    }
  };

  const onOpenFile = async (id: string, name?: string, path?: string) => {
    const filename = name || 'Preview';
    setPreviewPath(path || null);
    setPreviewTitle(filename);
    setPreviewFilename(filename);
    setPreviewMarkdown(null);
    setPreviewFile(null);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      if (usesInboxDocumentPreview(filename)) {
        const res = await fetch(
          `/itms/ai/api/knowledge/files/${encodeURIComponent(id)}/content?tree=inbox`,
          { headers: getAuthBearerHeaders() },
        );
        if (res.status === 404 || !res.ok) {
          setPreviewError('File not found.');
          return;
        }
        setPreviewFile(await res.blob());
        return;
      }
      const res = await fetch(
        `/itms/ai/api/knowledge/files/${encodeURIComponent(id)}/content?tree=markdown`,
        { headers: getAuthHeaders() },
      );
      if (res.status === 404 || !res.ok) {
        setPreviewError('File not found.');
        return;
      }
      setPreviewMarkdown(await res.text());
    } catch {
      setPreviewError('File not found.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const onDownload = async (file: KnowledgeFileMeta) => {
    const res = await fetch(
      `/itms/ai/api/knowledge/files/${encodeURIComponent(file.id)}/content?tree=inbox`,
      { headers: getAuthHeaders() },
    );
    if (!res.ok) {
      toast.error('Could not download this file');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.original_filename || 'download';
    link.click();
    URL.revokeObjectURL(url);
  };

  const onOpenHit = (hit: KnowledgeSearchHit) => {
    const resolved = resolveSearchHitDisplay(tree, hit);
    if (resolved.file) {
      void onOpenFile(
        resolved.file.id,
        resolved.title,
        resolved.file.inbox_relpath || resolved.file.markdown_relpath,
      );
      return;
    }
    clearPreview();
  };

  const requestDelete = (node: KnowledgeTreeNode) => {
    if (
      !canDeleteKnowledgeNode({
        node,
        library: currentLibrary,
        canWritePublic,
      })
    ) {
      return;
    }
    setPendingDelete(node);
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deletingPath) return;
    const node = pendingDelete;
    setDeletingPath(node.path);
    try {
      const result = await deleteKnowledgeNode({
        node,
        library: currentLibrary,
        headers: getAuthHeaders(),
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      const apply = (prev: KnowledgeTreeNode) =>
        removeNodeAtPath(prev, node.path);
      if (currentLibrary === 'public') setPublicTree(apply);
      else setPrivateTree(apply);
      if (previewPath && pathIsInsideDeleted(previewPath, node.path)) {
        clearPreview();
      }
      const nextPath = nextPathAfterDelete(currentPath, node.path);
      pathByLibraryRef.current[currentLibrary] = nextPath;
      setCurrentPath(nextPath);
      setPendingDelete(null);
      void loadTree(currentLibrary);
    } catch {
      toast.error('Could not delete this item');
    } finally {
      setDeletingPath(null);
    }
  };

  const runSearch = async (event: FormEvent) => {
    event.preventDefault();
    const query = searchDraft.trim();
    if (!query) {
      setHits(null);
      return;
    }
    const res = await fetch('/itms/ai/api/knowledge/search', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        query,
        mode: searchMode,
        limit: 10,
        library: currentLibrary,
        path: currentPath || undefined,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(
        typeof body.message === 'string' ? body.message : 'Search failed',
      );
      return;
    }
    setHits(Array.isArray(body.results) ? body.results : []);
  };

  const storageFull = Boolean(storage && storage.remainingBytes <= 0);
  const uploading = uploads.length > 0;
  const listingUploads = useMemo(
    () => visibleKnowledgeUploads(uploads, listingPath, currentLibrary),
    [uploads, listingPath, currentLibrary],
  );

  const toolbarSearch = (
    <form
      className="knowledge-search-form"
      onSubmit={(event) => void runSearch(event)}
    >
      <div className="knowledge-search-combo">
        <label className="knowledge-search-field">
          <Search className="knowledge-search-icon" size={16} aria-hidden />
          <input
            className="knowledge-search"
            value={searchDraft}
            onChange={(event) => {
              setSearchDraft(event.target.value);
              setHits(null);
            }}
            placeholder="Search files"
            aria-label="Search"
          />
        </label>
        <div className="knowledge-search-mode-wrap">
          <select
            className="knowledge-search-mode"
            value={searchMode}
            onChange={(event) =>
              setSearchMode(event.target.value as KnowledgeSearchMode)
            }
            aria-label="Search mode"
          >
            <option value="search">Keyword</option>
            <option value="vsearch">Semantic</option>
            <option value="query">Hybrid</option>
          </select>
          <ChevronDown
            className="knowledge-search-mode-caret"
            size={14}
            aria-hidden
          />
        </div>
      </div>
    </form>
  );

  const newFolderForm = (
    <KnowledgeCreateFolderDialog
      open={newFolderOpen}
      canWritePublic={canWritePublic}
      defaultLibrary={currentLibrary}
      currentPath={listingPath}
      onClose={() => setNewFolderOpen(false)}
      onCreate={createFolder}
    />
  );

  const uploadInput = (
    <>
      <button
        type="button"
        className="knowledge-btn"
        disabled={storageFull || publicWriteBlocked || uploading}
        title={
          publicWriteBlocked
            ? 'Public folders are read-only for this account.'
            : storageFull
              ? 'Storage full — delete files or ask an admin to raise your quota'
              : uploading
                ? 'Upload in progress'
                : 'Upload files'
        }
        onClick={() => fileInputRef.current?.click()}
      >
        <Plus size={16} aria-hidden />
        {uploading ? 'Uploading…' : 'Add file'}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={KNOWLEDGE_ACCEPT}
        className="knowledge-upload hidden"
        disabled={storageFull || publicWriteBlocked || uploading}
        onChange={(event) => {
          if (event.target.files && !uploadingRef.current)
            void uploadFiles(listingPath, event.target.files);
          event.target.value = '';
        }}
      />
    </>
  );

  if (initialLoading || libraryLoading) {
    return <KnowledgeLoading />;
  }

  const listing = (
    <KnowledgeListing
      items={listingItems}
      hits={hits}
      searching={hits !== null}
      tree={tree}
      tasks={tasks}
      uploads={listingUploads}
      onOpenDir={selectFolder}
      onOpenStructured={openStructured}
      onOpenFile={(id, name, path) => void onOpenFile(id, name, path)}
      onOpenHit={onOpenHit}
      onDownload={(file) => void onDownload(file)}
      onDelete={requestDelete}
      onDropFiles={(files) => void uploadFiles(listingPath, files)}
      canDelete={!publicWriteBlocked}
      deletingPath={deletingPath}
    />
  );

  return (
    <div className="knowledge-manager">
      {bannerError ? <p className="knowledge-banner">{bannerError}</p> : null}
      <div className="knowledge-detail-layout">
        <aside className="knowledge-detail-rail">
          {currentNode ? (
            <div className="knowledge-detail-folder-card">
              <div
                className="knowledge-folder-avatar knowledge-folder-avatar-lg"
                style={{
                  background: folderAvatarColor(
                    knowledgeFolderDisplayName(
                      currentNode.path,
                      currentNode.name,
                    ),
                  ),
                }}
              >
                {folderInitial(
                  knowledgeFolderDisplayName(
                    currentNode.path,
                    currentNode.name,
                  ),
                )}
              </div>
              <div className="knowledge-detail-folder-info">
                <div className="knowledge-detail-folder-name">
                  {knowledgeFolderDisplayName(
                    currentNode.path,
                    currentNode.name,
                  )}
                </div>
                <div className="knowledge-detail-folder-meta">
                  {structuredCurrent ? (
                    <span className="knowledge-structured-badge">
                      Structured
                    </span>
                  ) : (
                    `${fileCountInNode(currentNode)} files`
                  )}
                </div>
              </div>
            </div>
          ) : null}
          <nav className="knowledge-tree" aria-label="Folder tree">
            <KnowledgeLibraryTabs
              value={currentLibrary}
              onChange={selectLibraryTab}
            />
            <button
              type="button"
              className={
                currentPath === ''
                  ? 'knowledge-tree-item is-active'
                  : 'knowledge-tree-item'
              }
              onClick={() => selectFolder('', currentLibrary)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (event.dataTransfer.files?.length) {
                  void uploadFiles(
                    '',
                    event.dataTransfer.files,
                    currentLibrary,
                  );
                }
              }}
            >
              Folders
            </button>
            <KnowledgeTree
              node={tree}
              currentPath={currentPath}
              onSelect={(path) => {
                const node = nodeAtPath(tree, path);
                if (isStructuredKnowledgeNode(node)) {
                  openStructured(path, currentLibrary);
                  return;
                }
                selectFolder(path, currentLibrary);
              }}
              onDropFiles={(path, files) =>
                void uploadFiles(path, files, currentLibrary)
              }
            />
          </nav>
        </aside>
        <section className="knowledge-files-panel">
          <div className="knowledge-files-header">
            <div>
              <h2 className="knowledge-files-title">Files</h2>
              <p className="knowledge-files-subtitle">
                Private folders are just yours. Public folders are shared with
                signed-in users.
              </p>
            </div>
            <div className="knowledge-files-header-actions">
              {toolbarSearch}
              <button
                type="button"
                className="knowledge-btn-secondary"
                onClick={() => setNewFolderOpen(true)}
              >
                <FolderPlus size={16} aria-hidden />
                Create folder
              </button>
              {newFolderForm}
              {uploadInput}
            </div>
          </div>
          <StorageBar storage={storage} />
          <div className="knowledge-detail-main">{listing}</div>
        </section>
      </div>
      <KnowledgeDeleteDialog
        open={pendingDelete != null}
        copy={pendingDelete ? deleteConfirmCopy(pendingDelete) : ''}
        busy={deletingPath != null}
        onClose={() => {
          if (!deletingPath) setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
      <KnowledgePreview
        markdown={previewMarkdown}
        file={previewFile}
        filename={previewFilename}
        error={previewError}
        loading={previewLoading}
        title={previewTitle}
        onClose={clearPreview}
      />
    </div>
  );
}
