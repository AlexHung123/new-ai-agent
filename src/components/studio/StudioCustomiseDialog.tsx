'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, X } from 'lucide-react';
import type { StudioImplementedType, StudioPin } from '@/lib/studio/types';
import {
  INFOGRAPHIC_DETAILS,
  INFOGRAPHIC_LANGUAGES,
  INFOGRAPHIC_ORIENTATIONS,
  INFOGRAPHIC_STYLES,
  type InfographicDetail,
  type InfographicOrientation,
  type StudioCustomiseOptions,
  buildInfographicInstruction,
  defaultLanguageFromLocale,
  loadCustomiseOptions,
  saveCustomiseOptions,
  sortStudioPins,
} from '@/lib/studio/instruction';
import { useKnowledgeTree } from '@/lib/knowledge/useKnowledgeTree';
import {
  expandCustomiseSources,
  retainCustomiseSourceKeys,
  type CustomiseSourceKind,
} from '@/lib/studio/customiseSources';

function styleClass(name: string): string {
  return `is-${name.toLowerCase().replace(/\s+/g, '-')}`;
}

function SourceKindIcon({ kind }: { kind: CustomiseSourceKind }) {
  if (kind === 'pdf') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect x="4" y="3" width="16" height="18" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'note') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M7 3.5h7.5L20 9v11.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M14.5 3.5V9H20M8 13h8M8 17h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'folder') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4L11 7.5h7.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function StudioCustomiseDialog({
  open,
  type,
  pins,
  busy,
  error,
  onClose,
  onGenerate,
}: {
  open: boolean;
  type: StudioImplementedType;
  pins: StudioPin[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (input: { instruction: string; pins: StudioPin[] }) => void;
}) {
  const titleId = useId();
  const showLayout =
    type === 'infographic' || type === 'html_poster' || type === 'slides';
  const showStyle = type === 'infographic' || type === 'html_poster';
  const dialogTitle =
    type === 'infographic'
      ? 'Customise infographic'
      : type === 'html_poster'
        ? 'Customise HTML poster'
        : type === 'report'
          ? 'Customise report'
          : type === 'quiz'
            ? 'Customise quiz'
            : type === 'flashcards'
              ? 'Customise flashcards'
              : type === 'mind_map'
                ? 'Customise mind map'
                : type === 'audio_overview'
                  ? 'Customise audio overview'
                  : 'Customise slide deck';
  const sortedPins = useMemo(() => sortStudioPins(pins), [pins]);
  const { privateTree, publicTree } = useKnowledgeTree({ enabled: open });
  const sources = useMemo(
    () =>
      expandCustomiseSources(sortedPins, {
        private: privateTree,
        public: publicTree,
      }),
    [sortedPins, privateTree, publicTree],
  );
  const sourceKeys = useMemo(() => sources.map((item) => item.key), [sources]);
  const session = useRef<{ open: boolean; type: StudioImplementedType | null }>({
    open: false,
    type: null,
  });
  const [view, setView] = useState<'customise' | 'sources'>('customise');
  const [language, setLanguage] = useState<string>('English');
  const [orientation, setOrientation] = useState<InfographicOrientation>('Square');
  const [visualStyle, setVisualStyle] = useState<string>('Auto-select');
  const [detail, setDetail] = useState<InfographicDetail>('Standard');
  const [confirmedKeys, setConfirmedKeys] = useState<string[]>([]);
  const [draftKeys, setDraftKeys] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  const applyOptions = (options: StudioCustomiseOptions) => {
    setLanguage(options.language);
    setOrientation(options.orientation);
    setVisualStyle(options.visualStyle);
    setDetail(options.detail);
    setDescription(options.description || '');
  };

  useEffect(() => {
    if (!open) {
      session.current = { open: false, type: null };
      return;
    }
    const locale =
      typeof navigator !== 'undefined'
        ? navigator.language || defaultLanguageFromLocale()
        : undefined;
    const fresh = !session.current.open || session.current.type !== type;
    if (fresh) {
      applyOptions(loadCustomiseOptions(type, locale));
      setView('customise');
      setConfirmedKeys(sourceKeys);
      setDraftKeys(sourceKeys);
      session.current = { open: true, type };
      return;
    }
    setConfirmedKeys((current) => retainCustomiseSourceKeys(current, sourceKeys));
    setDraftKeys((current) => retainCustomiseSourceKeys(current, sourceKeys));
  }, [open, type, sourceKeys]);

  const options: StudioCustomiseOptions = {
    language,
    orientation,
    visualStyle,
    detail,
    description,
  };

  const persist = (next: StudioCustomiseOptions) => {
    saveCustomiseOptions(type, next);
  };

  const selectedSources = sources.filter((item) => confirmedKeys.includes(item.key));
  const selectedPins = selectedSources.map((item) => item.pin);
  const sourceCount = selectedSources.length;

  if (!open) return null;

  const openSources = () => {
    setDraftKeys(confirmedKeys.filter((key) => sourceKeys.includes(key)));
    setView('sources');
  };

  const closeSourcesWithoutConfirm = () => {
    setDraftKeys(confirmedKeys);
    setView('customise');
  };

  const confirmSources = () => {
    const next = draftKeys.filter((key) => sourceKeys.includes(key));
    if (next.length === 0) return;
    setConfirmedKeys(next);
    setView('customise');
  };

  const toggleDraft = (key: string) => {
    setDraftKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  };

  const allDraftSelected =
    sources.length > 0 && sources.every((item) => draftKeys.includes(item.key));

  const submit = () => {
    const nextPins = selectedPins.length > 0 ? selectedPins : sortedPins;
    persist(options);
    onGenerate({
      instruction: buildInfographicInstruction(options),
      pins: nextPins,
    });
  };

  return (
    <div className="studio-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`studio-dialog${view === 'sources' ? ' is-sources' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        {view === 'sources' ? (
          <>
            <div className="studio-dialog-header">
              <button
                type="button"
                className="studio-dialog-back"
                onClick={closeSourcesWithoutConfirm}
                aria-label="Back"
              >
                <ChevronLeft size={18} />
              </button>
              <h2 id={titleId}>Sources</h2>
              <button
                type="button"
                className="studio-dialog-close"
                onClick={onClose}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="studio-sources-toolbar">
              <span className="studio-sources-toolbar-spacer" />
              <label className="studio-sources-select-all">
                <span>Select all</span>
                <input
                  type="checkbox"
                  checked={allDraftSelected}
                  disabled={sources.length === 0}
                  onChange={() =>
                    setDraftKeys(allDraftSelected ? [] : sources.map((item) => item.key))
                  }
                />
              </label>
            </div>
            <ul className="studio-sources-picker">
              {sources.length === 0 ? (
                <li className="studio-dialog-hint">Pin sources in FILES first.</li>
              ) : (
                sources.map((item) => {
                  const checked = draftKeys.includes(item.key);
                  return (
                    <li key={item.key}>
                      <label className="studio-sources-row">
                        <span className={`studio-sources-icon is-${item.kind}`}>
                          <SourceKindIcon kind={item.kind} />
                        </span>
                        <span className="studio-sources-name" title={item.label}>
                          {item.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraft(item.key)}
                        />
                      </label>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="studio-dialog-footer">
              <button
                type="button"
                className="studio-dialog-secondary"
                onClick={onClose}
              >
                Generate later
              </button>
              <button
                type="button"
                className="studio-dialog-primary"
                onClick={confirmSources}
                disabled={draftKeys.length === 0}
              >
                Confirm
              </button>
            </div>
          </>
        ) : (
          <>
        <div className="studio-dialog-header">
          <h2 id={titleId}>
            {dialogTitle}
          </h2>
          <button
            type="button"
            className="studio-dialog-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <label className="studio-dialog-field">
          <span>Language</span>
          <select
            value={language}
            onChange={(event) => {
              const next = { ...options, language: event.target.value };
              setLanguage(next.language);
              persist(next);
            }}
          >
            {INFOGRAPHIC_LANGUAGES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        {showLayout ? (
        <fieldset className="studio-dialog-field">
          <legend>Orientation</legend>
          <div className="studio-segmented" role="radiogroup" aria-label="Orientation">
            {INFOGRAPHIC_ORIENTATIONS.map((item) => (
              <button
                key={item}
                type="button"
                className={item === orientation ? 'is-selected' : undefined}
                aria-pressed={item === orientation}
                onClick={() => {
                  const next = { ...options, orientation: item };
                  setOrientation(item);
                  persist(next);
                }}
              >
                {item}
              </button>
            ))}
          </div>
          {type === 'infographic' ? (
            <p className="studio-dialog-hint">
              Guides the layout of the content. Image resolution stays square.
            </p>
          ) : type === 'html_poster' ? (
            <p className="studio-dialog-hint">
              Guides the HTML layout. This is not a ComfyUI resolution setting.
            </p>
          ) : (
            <p className="studio-dialog-hint">
              Guides the layout. This is not a ComfyUI resolution setting.
            </p>
          )}
        </fieldset>
        ) : null}

        {showStyle ? (
        <fieldset className="studio-dialog-field">
          <legend>Visual style</legend>
          <div className="studio-style-row">
            {INFOGRAPHIC_STYLES.map((item) => (
              <button
                key={item}
                type="button"
                className={`studio-style-card ${styleClass(item)} ${
                  item === visualStyle ? 'is-selected' : ''
                }`}
                aria-pressed={item === visualStyle}
                onClick={() => {
                  const next = { ...options, visualStyle: item };
                  setVisualStyle(item);
                  persist(next);
                }}
              >
                <span className="studio-style-swatch" aria-hidden="true" />
                <span>{item}</span>
              </button>
            ))}
          </div>
        </fieldset>
        ) : null}

        <fieldset className="studio-dialog-field">
          <legend>Level of detail</legend>
          <div className="studio-segmented" role="radiogroup" aria-label="Level of detail">
            {INFOGRAPHIC_DETAILS.map((item) => (
              <button
                key={item}
                type="button"
                className={item === detail ? 'is-selected' : undefined}
                aria-pressed={item === detail}
                onClick={() => {
                  const next = { ...options, detail: item };
                  setDetail(item);
                  persist(next);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="studio-dialog-field">
          <span>Sources</span>
          {sortedPins.length === 0 ? (
            <p className="studio-dialog-hint">Pin sources in FILES first.</p>
          ) : (
            <button
              type="button"
              className="studio-sources-pill"
              onClick={openSources}
              aria-haspopup="dialog"
              aria-label={
                sourceCount === 1 ? '1 source' : `${sourceCount} sources`
              }
            >
              <span>
                {sourceCount === 1 ? '1 source' : `${sourceCount} sources`}
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <label className="studio-dialog-field">
          <span>
            {type === 'infographic'
              ? 'Describe the infographic'
              : type === 'html_poster'
                ? 'Describe the poster'
                : type === 'report'
                  ? 'Describe the report'
                  : type === 'quiz'
                    ? 'Describe the quiz'
                    : type === 'flashcards'
                      ? 'Describe the flashcards'
                      : type === 'mind_map'
                        ? 'Describe the mind map'
                        : type === 'audio_overview'
                          ? 'Describe the audio overview'
                          : 'Describe the slide deck'}
          </span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => {
              const next = { ...options, description: event.target.value };
              setDescription(event.target.value);
              persist(next);
            }}
            placeholder="Optional guidance for tone, emphasis, or what to include."
          />
        </label>

        {error ? <p className="studio-dialog-error">{error}</p> : null}

        <div className="studio-dialog-footer">
          <button type="button" className="studio-dialog-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="studio-dialog-primary"
            onClick={submit}
            disabled={busy || selectedPins.length === 0}
          >
            {busy ? 'Generating…' : 'Generate now'}
          </button>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
