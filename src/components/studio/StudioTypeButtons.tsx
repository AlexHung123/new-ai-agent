'use client';

import { STUDIO_COMING_SOON_TYPES, STUDIO_PHASE1_TYPES } from '@/lib/studio/types';
import type { StudioPhase1Type } from '@/lib/studio/types';
import { STUDIO_TYPE_LABELS } from '@/lib/studio/titles';
import { StudioTypeIcon } from './StudioTypeIcon';

export function StudioTypeButtons({
  disabled,
  creating,
  busyTypes,
  onCreate,
}: {
  disabled?: boolean;
  creating?: boolean;
  busyTypes?: Partial<Record<StudioPhase1Type, boolean>>;
  onCreate: (type: StudioPhase1Type) => void;
}) {
  return (
    <div className="studio-type-grid">
      {STUDIO_PHASE1_TYPES.map((type) => {
        const busy = Boolean(busyTypes?.[type]);
        return (
          <button
            key={type}
            type="button"
            className="studio-type-card"
            disabled={disabled || creating || busy}
            onClick={() => onCreate(type)}
          >
            <StudioTypeIcon type={type} className={`studio-type-card-icon is-${type}`} />
            <span className="studio-type-card-label">{STUDIO_TYPE_LABELS[type]}</span>
          </button>
        );
      })}
      {STUDIO_COMING_SOON_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          className="studio-type-card is-soon"
          disabled
          title="Coming soon"
        >
          <StudioTypeIcon
            type={type}
            className={`studio-type-card-icon is-${type}`}
          />
          <span className="studio-type-card-label">{STUDIO_TYPE_LABELS[type]}</span>
          <span className="studio-type-card-soon">Coming soon</span>
        </button>
      ))}
    </div>
  );
}
