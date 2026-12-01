'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { StudioPhase1Type, StudioPin } from '@/lib/studio/types';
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
import { formatKnowledgePin } from '@/lib/knowledge/library';

function styleClass(name: string): string {
  return `is-${name.toLowerCase().replace(/\s+/g, '-')}`;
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
  type: StudioPhase1Type;
  pins: StudioPin[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (input: { instruction: string; pins: StudioPin[] }) => void;
}) {
  const titleId = useId();
  const isInfographic = type === 'infographic';
  const sortedPins = useMemo(() => sortStudioPins(pins), [pins]);
  const [language, setLanguage] = useState<string>('English');
  const [orientation, setOrientation] = useState<InfographicOrientation>('Square');
  const [visualStyle, setVisualStyle] = useState<string>('Auto-select');
  const [detail, setDetail] = useState<InfographicDetail>('Standard');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [description, setDescription] = useState('');

  const applyOptions = (options: StudioCustomiseOptions) => {
    setLanguage(options.language);
    setOrientation(options.orientation);
    setVisualStyle(options.visualStyle);
    setDetail(options.detail);
    setDescription(options.description || '');
  };

  useEffect(() => {
    if (!open) return;
    const locale =
      typeof navigator !== 'undefined'
        ? navigator.language || defaultLanguageFromLocale()
        : undefined;
    applyOptions(loadCustomiseOptions(type, locale));
    setSelectedKeys(sortedPins.map((pin) => formatKnowledgePin(pin)));
  }, [open, type, sortedPins]);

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

  const selectedPins = sortedPins.filter((pin) =>
    selectedKeys.includes(formatKnowledgePin(pin)),
  );

  if (!open) return null;

  const togglePin = (key: string) => {
    setSelectedKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  };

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
        className="studio-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-dialog-header">
          <h2 id={titleId}>
            {isInfographic ? 'Customise infographic' : 'Customise HTML poster'}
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
          {isInfographic ? (
            <p className="studio-dialog-hint">
              Guides the layout of the content. Image resolution stays square.
            </p>
          ) : (
            <p className="studio-dialog-hint">
              Guides the HTML layout. This is not a ComfyUI resolution setting.
            </p>
          )}
        </fieldset>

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

        <fieldset className="studio-dialog-field">
          <legend>Sources</legend>
          <div className="studio-source-list">
            {sortedPins.length === 0 ? (
              <p className="studio-dialog-hint">Pin sources in FILES first.</p>
            ) : (
              sortedPins.map((pin) => {
                const key = formatKnowledgePin(pin);
                return (
                  <label key={key} className="studio-source-option">
                    <input
                      type="checkbox"
                      checked={selectedKeys.includes(key)}
                      onChange={() => togglePin(key)}
                    />
                    <span>{key}</span>
                  </label>
                );
              })
            )}
          </div>
        </fieldset>

        <label className="studio-dialog-field">
          <span>{isInfographic ? 'Describe the infographic' : 'Describe the poster'}</span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => {
              const next = { ...options, description: event.target.value };
              setDescription(event.target.value);
              persist(next);
            }}
            placeholder={
              isInfographic
                ? 'Optional guidance for style, colour, or what to emphasise.'
                : 'Optional guidance for tone, emphasis, or sections to include.'
            }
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
      </div>
    </div>
  );
}

