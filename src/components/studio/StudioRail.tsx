'use client';

import { useState } from 'react';
import { useChat } from '@/lib/hooks/useChat';
import { studioTabId } from '@/lib/chat/writingPreviewTabs';
import { parseKnowledgePins } from '@/lib/knowledge/library';
import { getAuthHeaders } from '@/lib/utils/auth';
import type { StudioItem, StudioPhase1Type } from '@/lib/studio/types';
import { STUDIO_PHASE1_TYPES } from '@/lib/studio/types';
import { useRightPanel } from '../RightPanelContext';
import { StudioItemPreview, isStudioImageItem } from './StudioItemPreview';
import { StudioItemList } from './StudioItemList';
import { StudioTypeButtons } from './StudioTypeButtons';

const EMPTY_PINS_COPY =
  "I don't see any sources. Pin a folder from FILES first.";

export default function StudioRail() {
  const { chatId, knowledgeFolder } = useChat();
  const {
    studioItems,
    studioItemsError,
    refreshStudioItems,
    previewTabs,
    setStudioItemId,
  } = useRightPanel();
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const pins = parseKnowledgePins(knowledgeFolder);
  const hasPins = pins.length > 0;
  const studioItemId =
    previewTabs.find((tab) => tab.id === studioTabId())?.studioItemId ?? null;
  const typeBusy = (type: StudioPhase1Type) =>
    studioItems.some(
      (item) =>
        item.type === type &&
        (item.status === 'queued' || item.status === 'running'),
    );

  const createJob = async (type: StudioPhase1Type, previousItemId?: string) => {
    if (!chatId || !hasPins) return;
    setCreating(true);
    setActionError(null);
    try {
      const res = await fetch('/itms/ai/api/studio/jobs', {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          type,
          chatId,
          ...(previousItemId ? { previousItemId } : {}),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          (body && typeof body.message === 'string' && body.message) ||
            'Could not create Studio artifact',
        );
      }
      await refreshStudioItems();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not create Studio artifact',
      );
    } finally {
      setCreating(false);
    }
  };

  const downloadItem = async (item: StudioItem) => {
    try {
      const res = await fetch(
        `/itms/ai/api/studio/items/${encodeURIComponent(item.id)}/content?download=1`,
        { headers: getAuthHeaders() },
      );
      if (!res.ok) throw new Error('Could not download artifact');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isStudioImageItem(item)
        ? `${item.title || item.id}.png`
        : `${item.title || item.id}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not download artifact',
      );
    }
  };

  const deleteItem = async (item: StudioItem) => {
    if (!window.confirm(`Delete ${item.title || 'this artifact'}?`)) return;
    try {
      const res = await fetch(
        `/itms/ai/api/studio/items/${encodeURIComponent(item.id)}`,
        { method: 'DELETE', headers: getAuthHeaders() },
      );
      if (!res.ok) throw new Error('Could not delete artifact');
      if (studioItemId === item.id) setStudioItemId(null);
      await refreshStudioItems();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not delete artifact',
      );
    }
  };

  if (studioItemId) {
    return (
      <div className="studio-rail">
        <StudioItemPreview
          itemId={studioItemId}
          item={studioItems.find((row) => row.id === studioItemId) ?? null}
          onBack={() => setStudioItemId(null)}
        />
      </div>
    );
  }

  return (
    <div className="studio-rail">
      <h2 className="studio-rail-title">Studio</h2>
      {!hasPins ? <p className="studio-rail-empty">{EMPTY_PINS_COPY}</p> : null}
      <StudioTypeButtons
        disabled={!hasPins}
        creating={creating}
        busyTypes={{
          infographic: typeBusy('infographic'),
          html_poster: typeBusy('html_poster'),
        }}
        onCreate={(type) => void createJob(type)}
      />
      {studioItemsError ? (
        <p className="studio-rail-error">{studioItemsError}</p>
      ) : null}
      {actionError ? <p className="studio-rail-error">{actionError}</p> : null}
      <StudioItemList
        items={studioItems}
        onOpen={(item) => setStudioItemId(item.id)}
        onDownload={(item) => void downloadItem(item)}
        onDelete={(item) => void deleteItem(item)}
        onRegenerate={(item) => {
          if ((STUDIO_PHASE1_TYPES as readonly string[]).includes(item.type)) {
            void createJob(item.type as StudioPhase1Type, item.id);
          }
        }}
      />
    </div>
  );
}
