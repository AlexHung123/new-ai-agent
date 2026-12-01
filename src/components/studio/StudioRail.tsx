'use client';

import { useState } from 'react';
import { useChat } from '@/lib/hooks/useChat';
import { studioTabId } from '@/lib/chat/writingPreviewTabs';
import { parseKnowledgePins } from '@/lib/knowledge/library';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import type { StudioItem, StudioPhase1Type, StudioPin } from '@/lib/studio/types';
import { STUDIO_PHASE1_TYPES } from '@/lib/studio/types';
import { useRightPanel } from '../RightPanelContext';
import { StudioItemPreview, isStudioImageItem } from './StudioItemPreview';
import { StudioItemList } from './StudioItemList';
import { StudioTypeButtons } from './StudioTypeButtons';
import { StudioInfographicDialog } from './StudioInfographicDialog';
import { StudioHtmlPosterDialog } from './StudioHtmlPosterDialog';

const EMPTY_PINS_COPY =
  "I don't see any sources. Pin a folder from FILES first.";

export default function StudioRail() {
  const { chatId, knowledgeFolder, focusMode } = useChat();
  const {
    studioItems,
    studioItemsError,
    refreshStudioItems,
    previewTabs,
    setStudioItemId,
  } = useRightPanel();
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [infographicOpen, setInfographicOpen] = useState(false);
  const [htmlPosterOpen, setHtmlPosterOpen] = useState(false);
  const [regenerateItemId, setRegenerateItemId] = useState<string | undefined>();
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
  const visibleError =
    actionError && studioItemsError && actionError === studioItemsError
      ? actionError
      : actionError || studioItemsError;

  const createJob = async (input: {
    type: StudioPhase1Type;
    instruction?: string;
    pins?: StudioPin[];
    previousItemId?: string;
  }) => {
    if (!chatId || !hasPins) return;
    setCreating(true);
    setActionError(null);
    try {
      const res = await fetch(appApiUrl('/api/studio/jobs'), {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          type: input.type,
          chatId,
          focusMode,
          pins: input.pins ?? pins,
          ...(input.instruction ? { instruction: input.instruction } : {}),
          ...(input.previousItemId ? { previousItemId: input.previousItemId } : {}),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          (body && typeof body.message === 'string' && body.message) ||
            'Could not create Studio artifact',
        );
      }
      setInfographicOpen(false);
      setHtmlPosterOpen(false);
      setRegenerateItemId(undefined);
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
        appApiUrl(
          `/api/studio/items/${encodeURIComponent(item.id)}/content?download=1`,
        ),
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
        appApiUrl(`/api/studio/items/${encodeURIComponent(item.id)}`),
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
        onCreate={(type) => {
          setActionError(null);
          setRegenerateItemId(undefined);
          if (type === 'infographic') setInfographicOpen(true);
          else setHtmlPosterOpen(true);
        }}
      />
      {visibleError ? <p className="studio-rail-error">{visibleError}</p> : null}
      <StudioItemList
        items={studioItems}
        onOpen={(item) => setStudioItemId(item.id)}
        onDownload={(item) => void downloadItem(item)}
        onDelete={(item) => void deleteItem(item)}
        onRegenerate={(item) => {
          if (!(STUDIO_PHASE1_TYPES as readonly string[]).includes(item.type)) {
            return;
          }
          setActionError(null);
          setRegenerateItemId(item.id);
          if (item.type === 'infographic') setInfographicOpen(true);
          else setHtmlPosterOpen(true);
        }}
      />
      <StudioInfographicDialog
        open={infographicOpen}
        pins={pins}
        busy={creating}
        error={infographicOpen ? actionError : null}
        onClose={() => {
          setInfographicOpen(false);
          setRegenerateItemId(undefined);
        }}
        onGenerate={({ instruction, pins: nextPins }) =>
          void createJob({
            type: 'infographic',
            instruction,
            pins: nextPins,
            previousItemId: regenerateItemId,
          })
        }
      />
      <StudioHtmlPosterDialog
        open={htmlPosterOpen}
        busy={creating}
        error={htmlPosterOpen ? actionError : null}
        onClose={() => {
          setHtmlPosterOpen(false);
          setRegenerateItemId(undefined);
        }}
        onGenerate={({ instruction }) =>
          void createJob({
            type: 'html_poster',
            instruction,
            previousItemId: regenerateItemId,
          })
        }
      />
    </div>
  );
}
