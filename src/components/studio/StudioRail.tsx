'use client';

import { useState } from 'react';
import { useChat } from '@/lib/hooks/useChat';
import { parseKnowledgePins } from '@/lib/knowledge/library';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import type { StudioItem, StudioImplementedType, StudioPin } from '@/lib/studio/types';
import { isStudioImplementedType } from '@/lib/studio/types';
import { studioDownloadFilename } from '@/lib/studio/artifacts';
import { useRightPanel } from '../RightPanelContext';
import { StudioItemList } from './StudioItemList';
import { StudioTypeButtons } from './StudioTypeButtons';
import { StudioCustomiseDialog } from './StudioCustomiseDialog';
import { StudioLightbox } from './StudioLightbox';
import { StudioRenameDialog } from './StudioRenameDialog';
import { StudioPromptDialog } from './StudioPromptDialog';
import { questionLocaleFromLanguage } from '@/lib/chat/pinQuestions';

const EMPTY_PINS_COPY = 'Pin sources in FILES first.';
const EMPTY_PINS_COPY_ZH = '請先在 FILES 釘選來源。';

export default function StudioRail() {
  const { chatId, knowledgeFolder, focusMode } = useChat();
  const { studioItems, studioItemsError, refreshStudioItems } = useRightPanel();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [customiseType, setCustomiseType] = useState<StudioImplementedType | null>(null);
  const [regenerateItemId, setRegenerateItemId] = useState<string | undefined>();
  const [lightboxItem, setLightboxItem] = useState<StudioItem | null>(null);
  const [renameItem, setRenameItem] = useState<StudioItem | null>(null);
  const [promptItem, setPromptItem] = useState<StudioItem | null>(null);
  const pins = parseKnowledgePins(knowledgeFolder);
  const zh =
    questionLocaleFromLanguage(
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    ) === 'zh-Hant';
  const hasPins = pins.length > 0;
  const typeBusy = (type: StudioImplementedType) =>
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
    type: StudioImplementedType;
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
      setCustomiseType(null);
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
      a.download = studioDownloadFilename(item);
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
      if (lightboxItem?.id === item.id) setLightboxItem(null);
      await refreshStudioItems();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not delete artifact',
      );
    }
  };

  const rename = async (title: string) => {
    if (!renameItem) return;
    setRenaming(true);
    setActionError(null);
    try {
      const res = await fetch(
        appApiUrl(`/api/studio/items/${encodeURIComponent(renameItem.id)}`),
        {
          method: 'PATCH',
          headers: {
            ...getAuthHeaders(),
            'content-type': 'application/json',
          },
          body: JSON.stringify({ title }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          (body && typeof body.message === 'string' && body.message) ||
            'Could not rename artifact',
        );
      }
      setRenameItem(null);
      await refreshStudioItems();
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not rename artifact',
      );
    } finally {
      setRenaming(false);
    }
  };

  const openCustomise = (type: StudioImplementedType, previousItemId?: string) => {
    setActionError(null);
    setRegenerateItemId(previousItemId);
    setCustomiseType(type);
  };

  return (
    <div className="studio-rail">
      <h2 className="studio-rail-title">Studio</h2>
      {!hasPins ? (
        <p className="studio-rail-empty">
          {zh ? EMPTY_PINS_COPY_ZH : EMPTY_PINS_COPY}
        </p>
      ) : null}
      <StudioTypeButtons
        disabled={!hasPins}
        creating={creating}
        busyTypes={{
          infographic: typeBusy('infographic'),
          html_poster: typeBusy('html_poster'),
          report: typeBusy('report'),
          quiz: typeBusy('quiz'),
          flashcards: typeBusy('flashcards'),
          mind_map: typeBusy('mind_map'),
          audio_overview: typeBusy('audio_overview'),
          slides: typeBusy('slides'),
        }}
        onCreate={(type) => openCustomise(type)}
      />
      {visibleError ? <p className="studio-rail-error">{visibleError}</p> : null}
      <StudioItemList
        items={studioItems}
        onOpen={(item) => setLightboxItem(item)}
        onDownload={(item) => void downloadItem(item)}
        onRename={(item) => {
          setActionError(null);
          setRenameItem(item);
        }}
        onDelete={(item) => void deleteItem(item)}
        onRegenerate={(item) => {
          if (!isStudioImplementedType(item.type)) {
            return;
          }
          openCustomise(item.type, item.id);
        }}
        onQuickRegenerate={(item) => {
          if (!isStudioImplementedType(item.type)) {
            return;
          }
          void createJob({
            type: item.type,
            instruction: item.instruction || undefined,
            pins: hasPins ? pins : item.pins,
            previousItemId: item.id,
          });
        }}
        currentPins={pins}
        onViewPrompt={(item) => setPromptItem(item)}
      />
      <StudioCustomiseDialog
        open={customiseType !== null}
        type={customiseType || 'infographic'}
        pins={pins}
        busy={creating}
        error={customiseType ? actionError : null}
        onClose={() => {
          setCustomiseType(null);
          setRegenerateItemId(undefined);
        }}
        onGenerate={({ instruction, pins: nextPins }) =>
          void createJob({
            type: customiseType || 'infographic',
            instruction,
            pins: nextPins,
            previousItemId: regenerateItemId,
          })
        }
      />
      <StudioRenameDialog
        open={Boolean(renameItem)}
        title={renameItem?.title || ''}
        busy={renaming}
        error={renameItem ? actionError : null}
        onClose={() => setRenameItem(null)}
        onSave={(title) => void rename(title)}
      />
      {promptItem ? (
        <StudioPromptDialog item={promptItem} onClose={() => setPromptItem(null)} />
      ) : null}
      {lightboxItem ? (
        <StudioLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
      ) : null}
    </div>
  );
}
