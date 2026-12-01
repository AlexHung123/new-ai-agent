'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import {
  defaultRightPanelOpen,
  RIGHT_PANEL_OPEN_STORAGE_KEY,
  usesRightPanel,
} from '@/lib/chat/rightPanel';
import { isKnowledgeFocusMode } from '@/lib/agents';
import { useChat } from '@/lib/hooks/useChat';
import {
  DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  type StudioItem,
} from '@/lib/studio/types';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import {
  activeTabAfterClose,
  closePreviewTab as removePreviewTab,
  htmlPageTabId,
  knowledgeFileTabId,
  openPreviewTab,
  shouldHidePanel,
  studioTabId,
  writingFileTabId,
  type PreviewTab,
} from '@/lib/chat/writingPreviewTabs';

type RightPanelContextValue = {
  enabled: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  activeHtmlPageId: string | null;
  openHtmlPage: (id: string) => void;
  previewTabs: PreviewTab[];
  activePreviewTabId: string | null;
  selectPreviewTab: (id: string) => void;
  closePreviewTab: (id: string) => void;
  openWritingFile: (id: string, label?: string) => void;
  openKnowledgeFile: (id: string, label?: string) => void;
  studioItems: StudioItem[];
  studioItemsError: string | null;
  refreshStudioItems: () => Promise<void>;
  studioAvailable: boolean;
  openStudioTab: (opts: { reason: 'bootstrap' | 'user' }) => void;
  setStudioItemId: (itemId: string | null) => void;
};

const RightPanelContext = createContext<RightPanelContextValue>({
  enabled: false,
  open: false,
  setOpen: () => {},
  toggle: () => {},
  activeHtmlPageId: null,
  openHtmlPage: () => {},
  previewTabs: [],
  activePreviewTabId: null,
  selectPreviewTab: () => {},
  closePreviewTab: () => {},
  openWritingFile: () => {},
  openKnowledgeFile: () => {},
  studioItems: [],
  studioItemsError: null,
  refreshStudioItems: async () => {},
  studioAvailable: false,
  openStudioTab: () => {},
  setStudioItemId: () => {},
});

export function useRightPanel() {
  return useContext(RightPanelContext);
}

function persistOpen(open: boolean) {
  try {
    window.localStorage.setItem(RIGHT_PANEL_OPEN_STORAGE_KEY, open ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function RightPanelProvider({ children }: { children: ReactNode }) {
  const { focusMode, chatId } = useChat();
  const enabled = usesRightPanel(focusMode);
  const [open, setOpenState] = useState(true);
  const [activeHtmlPageId, setActiveHtmlPageId] = useState<string | null>(null);
  const [previewTabs, setPreviewTabs] = useState<PreviewTab[]>([]);
  const [activePreviewTabId, setActivePreviewTabId] = useState<string | null>(
    null,
  );
  const [studioItems, setStudioItems] = useState<StudioItem[]>([]);
  const [studioItemsError, setStudioItemsError] = useState<string | null>(null);
  const [studioAvailable, setStudioAvailable] = useState(false);
  const [studioPollNonce, setStudioPollNonce] = useState(0);
  const studioChatIdRef = useRef(chatId);
  studioChatIdRef.current = chatId;
  const previewTabsRef = useRef(previewTabs);
  const activePreviewTabIdRef = useRef(activePreviewTabId);
  const studioBootstrappedChatIds = useRef(new Set<string>());
  const studioDismissedChatIds = useRef(new Set<string>());
  previewTabsRef.current = previewTabs;
  activePreviewTabIdRef.current = activePreviewTabId;

  useEffect(() => {
    if (defaultRightPanelOpen(focusMode)) {
      setOpenState(true);
      return;
    }
    if (isKnowledgeFocusMode(focusMode)) {
      if (shouldHidePanel(previewTabsRef.current)) setOpenState(false);
      return;
    }
    try {
      const stored = window.localStorage.getItem(RIGHT_PANEL_OPEN_STORAGE_KEY);
      if (stored === '0') setOpenState(false);
      if (stored === '1') setOpenState(true);
    } catch {
      /* ignore */
    }
  }, [focusMode]);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    persistOpen(next);
  }, []);

  const toggle = useCallback(() => {
    setOpenState((prev) => {
      const next = !prev;
      persistOpen(next);
      return next;
    });
  }, []);

  const showPanel = useCallback(() => {
    setOpenState(true);
    persistOpen(true);
  }, []);

  const openHtmlPage = useCallback(
    (id: string) => {
      const pageId = id.trim();
      if (!pageId) return;
      const tab: PreviewTab = {
        id: htmlPageTabId(pageId),
        label: 'HTML page',
        kind: 'html',
        pageId,
      };
      const next = openPreviewTab(previewTabsRef.current, tab);
      previewTabsRef.current = next;
      activePreviewTabIdRef.current = tab.id;
      setPreviewTabs(next);
      setActivePreviewTabId(tab.id);
      setActiveHtmlPageId(pageId);
      showPanel();
    },
    [showPanel],
  );

  const openWritingFile = useCallback(
    (id: string, label?: string) => {
      const fileId = id.trim();
      if (!fileId) return;
      const tab: PreviewTab = {
        id: writingFileTabId(fileId),
        label: label?.trim() || fileId,
        kind: 'file',
        fileId,
      };
      const next = openPreviewTab(previewTabsRef.current, tab);
      previewTabsRef.current = next;
      activePreviewTabIdRef.current = tab.id;
      setPreviewTabs(next);
      setActivePreviewTabId(tab.id);
      showPanel();
    },
    [showPanel],
  );

  const openKnowledgeFile = useCallback(
    (id: string, label?: string) => {
      const fileId = id.trim();
      if (!fileId) return;
      const tab: PreviewTab = {
        id: knowledgeFileTabId(fileId),
        label: label?.trim() || fileId,
        kind: 'file',
        source: 'knowledge',
        fileId,
      };
      const next = openPreviewTab(previewTabsRef.current, tab);
      previewTabsRef.current = next;
      activePreviewTabIdRef.current = tab.id;
      setPreviewTabs(next);
      setActivePreviewTabId(tab.id);
      showPanel();
    },
    [showPanel],
  );

  const selectPreviewTab = useCallback((id: string) => {
    activePreviewTabIdRef.current = id;
    setActivePreviewTabId(id);
    const tab = previewTabsRef.current.find((item) => item.id === id);
    if (tab?.kind === 'html' && tab.pageId) setActiveHtmlPageId(tab.pageId);
  }, []);

  const closePreviewTab = useCallback((id: string) => {
    if (id === studioTabId() && chatId) {
      studioDismissedChatIds.current.add(chatId);
    }
    const prev = previewTabsRef.current;
    const next = removePreviewTab(prev, id);
    const activeId = activeTabAfterClose(
      prev,
      id,
      activePreviewTabIdRef.current,
    );
    previewTabsRef.current = next;
    activePreviewTabIdRef.current = activeId;
    setPreviewTabs(next);
    setActivePreviewTabId(activeId);
    const active = next.find((tab) => tab.id === activeId);
    setActiveHtmlPageId(active?.kind === 'html' ? active.pageId ?? null : null);
    if (shouldHidePanel(next)) {
      setOpenState(false);
      persistOpen(false);
    }
  }, [chatId]);

  const openStudioTab = useCallback(
    (opts: { reason: 'bootstrap' | 'user' }) => {
      const id = studioTabId();
      if (opts.reason === 'bootstrap' && chatId && studioBootstrappedChatIds.current.has(chatId)) {
        return;
      }
      const tab: PreviewTab = {
        id,
        kind: 'studio',
        label: 'Studio',
        source: 'studio',
      };
      const next = openPreviewTab(previewTabsRef.current, tab);
      previewTabsRef.current = next;
      setPreviewTabs(next);
      const shouldSelect =
        opts.reason === 'user' || !activePreviewTabIdRef.current;
      if (shouldSelect) {
        activePreviewTabIdRef.current = id;
        setActivePreviewTabId(id);
      }
      if (opts.reason === 'bootstrap' && chatId) {
        studioBootstrappedChatIds.current.add(chatId);
      }
      if (opts.reason === 'user') {
        showPanel();
        return;
      }
      let persistedClosed = false;
      try {
        persistedClosed =
          window.localStorage.getItem(RIGHT_PANEL_OPEN_STORAGE_KEY) === '0';
      } catch {
        persistedClosed = false;
      }
      const dismissed = Boolean(chatId && studioDismissedChatIds.current.has(chatId));
      if (persistedClosed && dismissed) return;
      if (!persistedClosed) showPanel();
    },
    [chatId, showPanel],
  );

  const setStudioItemId = useCallback((itemId: string | null) => {
    const id = studioTabId();
    const existing = previewTabsRef.current.find((tab) => tab.id === id);
    if (!existing) return;
    const tab: PreviewTab = {
      ...existing,
      studioItemId: itemId || undefined,
    };
    const next = openPreviewTab(previewTabsRef.current, tab);
    previewTabsRef.current = next;
    setPreviewTabs(next);
  }, []);

  const loadStudioItems = useCallback(async (): Promise<StudioItem[]> => {
    const requestedChatId = chatId;
    if (!requestedChatId) {
      setStudioItems([]);
      return [];
    }
    try {
      const res = await fetch(
        appApiUrl(`/api/studio/items?chatId=${encodeURIComponent(requestedChatId)}`),
        { headers: getAuthHeaders() },
      );
      const body = await res.json().catch(() => null);
      if (studioChatIdRef.current !== requestedChatId) return [];
      if (!res.ok) {
        setStudioItemsError(
          (body && typeof body.message === 'string' && body.message) ||
            'Could not load Studio items.',
        );
        return [];
      }
      const items = Array.isArray(body?.items) ? (body.items as StudioItem[]) : [];
      setStudioItems(items);
      setStudioItemsError(null);
      return items;
    } catch (error) {
      if (studioChatIdRef.current !== requestedChatId) return [];
      setStudioItemsError(
        error instanceof Error ? error.message : 'Could not load Studio items.',
      );
      return [];
    }
  }, [chatId]);

  const refreshStudioItems = useCallback(async () => {
    const items = await loadStudioItems();
    if (
      items.some((item) => item.status === 'queued' || item.status === 'running')
    ) {
      setStudioPollNonce((value) => value + 1);
    }
  }, [loadStudioItems]);

  useEffect(() => {
    if (!isKnowledgeFocusMode(focusMode) || !chatId) {
      setStudioAvailable(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(appApiUrl('/api/studio/health'), {
          headers: getAuthHeaders(),
        });
        if (cancelled) return;
        if (!res.ok) {
          setStudioAvailable(false);
          return;
        }
        setStudioAvailable(true);
        openStudioTab({ reason: 'bootstrap' });
      } catch {
        if (!cancelled) setStudioAvailable(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [focusMode, chatId, openStudioTab]);

  useEffect(() => {
    if (!studioAvailable || !chatId || !isKnowledgeFocusMode(focusMode)) {
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const started = Date.now();
    const tick = async () => {
      if (cancelled) return;
      if (Date.now() - started > DEFAULT_STUDIO_JOB_TIMEOUT_MS) return;
      const items = await loadStudioItems();
      if (cancelled) return;
      const busy = items.some(
        (item) => item.status === 'queued' || item.status === 'running',
      );
      if (busy) timer = setTimeout(() => void tick(), 1500);
    };
    void tick();
    const onFocus = () => {
      void loadStudioItems();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [studioAvailable, chatId, focusMode, loadStudioItems, studioPollNonce]);

  const value = useMemo(
    () => ({
      enabled,
      open,
      setOpen,
      toggle,
      activeHtmlPageId,
      openHtmlPage,
      previewTabs,
      activePreviewTabId,
      selectPreviewTab,
      closePreviewTab,
      openWritingFile,
      openKnowledgeFile,
      studioItems,
      studioItemsError,
      refreshStudioItems,
      studioAvailable,
      openStudioTab,
      setStudioItemId,
    }),
    [
      activeHtmlPageId,
      activePreviewTabId,
      closePreviewTab,
      enabled,
      open,
      openHtmlPage,
      openKnowledgeFile,
      openWritingFile,
      previewTabs,
      selectPreviewTab,
      setOpen,
      toggle,
      studioItems,
      studioItemsError,
      refreshStudioItems,
      studioAvailable,
      openStudioTab,
      setStudioItemId,
    ],
  );

  return (
    <RightPanelContext.Provider value={value}>
      {children}
    </RightPanelContext.Provider>
  );
}

function PanelIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </svg>
  );
}

export function RightPanelToggle({ className }: { className?: string }) {
  const { enabled, open, toggle } = useRightPanel();
  const pathname = usePathname();
  const onChat = pathname === '/' || pathname.startsWith('/c/');
  if (!enabled || !onChat) return null;
  return (
    <button
      type="button"
      className={`right-panel-toggle${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
      onClick={toggle}
      aria-controls="file-panel"
      aria-expanded={open}
      title={open ? 'Hide panel' : 'Show panel'}
      aria-label={open ? 'Hide panel' : 'Show panel'}
    >
      <PanelIcon />
    </button>
  );
}

export function RightPanelHideButton() {
  const { open, setOpen } = useRightPanel();
  return (
    <button
      type="button"
      className="right-panel-hide"
      onClick={() => setOpen(false)}
      aria-controls="file-panel"
      aria-expanded={open}
      title="Hide panel"
      aria-label="Hide panel"
    >
      <PanelIcon />
    </button>
  );
}
