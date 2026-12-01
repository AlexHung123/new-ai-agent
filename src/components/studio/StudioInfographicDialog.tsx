'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { StudioPin } from '@/lib/studio/types';
import {
  INFOGRAPHIC_DETAILS,
  INFOGRAPHIC_LANGUAGES,
  INFOGRAPHIC_ORIENTATIONS,
  INFOGRAPHIC_STYLES,
  type InfographicDetail,
  type InfographicOrientation,
  type InfographicStyle,
  buildInfographicInstruction,
} from '@/lib/studio/instruction';
import { formatKnowledgePin } from '@/lib/knowledge/library';

const ALL_SOURCES = '__all__';

export function StudioInfographicDialog({
  open,
  pins,
  busy,
  error,
  onClose,
  onGenerate,
}: {
  open: boolean;
  pins: StudioPin[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (input: { instruction: string; pins: StudioPin[] }) => void;
}) {
  const titleId = useId();
  const [language, setLanguage] = useState<string>('English');
  const [orientation, setOrientation] = useState<InfographicOrientation>('Square');
  const [visualStyle, setVisualStyle] = useState<InfographicStyle>('Auto-select');
  const [detail, setDetail] = useState<InfographicDetail>('Standard');
  const [sourceKey, setSourceKey] = useState(ALL_SOURCES);
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setLanguage('English');
    setOrientation('Square');
    setVisualStyle('Auto-select');
    setDetail('Standard');
    setSourceKey(ALL_SOURCES);
    setDescription('');
  }, [open]);

  const selectedPins = useMemo(() => {
    if (sourceKey === ALL_SOURCES) return pins;
    return pins.filter((pin) => formatKnowledgePin(pin) === sourceKey);
  }, [pins, sourceKey]);

  if (!open) return null;

  const submit = () => {
    onGenerate({
      instruction: buildInfographicInstruction({
        language,
        orientation,
        visualStyle,
        detail,
        description,
      }),
      pins: selectedPins.length > 0 ? selectedPins : pins,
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
          <h2 id={titleId}>Customise infographic</h2>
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
            onChange={(event) => setLanguage(event.target.value)}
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
                onClick={() => setOrientation(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <p className="studio-dialog-hint">
            Guides the layout of the content. Image resolution stays square.
          </p>
        </fieldset>

        <fieldset className="studio-dialog-field">
          <legend>Visual style</legend>
          <div className="studio-style-row">
            {INFOGRAPHIC_STYLES.map((item) => (
              <button
                key={item}
                type="button"
                className={`studio-style-card is-${item.toLowerCase().replace(/\s+/g, '-')} ${
                  item === visualStyle ? 'is-selected' : ''
                }`}
                aria-pressed={item === visualStyle}
                onClick={() => setVisualStyle(item)}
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
                onClick={() => setDetail(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="studio-dialog-field">
          <span>Sources</span>
          <select
            value={sourceKey}
            onChange={(event) => setSourceKey(event.target.value)}
          >
            <option value={ALL_SOURCES}>All pinned sources ({pins.length})</option>
            {pins.map((pin) => {
              const key = formatKnowledgePin(pin);
              return (
                <option key={key} value={key}>
                  {key}
                </option>
              );
            })}
          </select>
        </label>

        <label className="studio-dialog-field">
          <span>Describe the infographic</span>
          <textarea
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Optional guidance for style, colour, or what to emphasise."
          />
        </label>

        {error ? <p className="studio-dialog-error">{error}</p> : null}

        <div className="studio-dialog-footer">
          <button type="button" className="studio-dialog-secondary" onClick={onClose}>
            Generate later
          </button>
          <button
            type="button"
            className="studio-dialog-primary"
            onClick={submit}
            disabled={busy}
          >
            {busy ? 'Generating…' : 'Generate now'}
          </button>
        </div>
      </div>
    </div>
  );
}
