'use client';

import { STUDIO_IMPLEMENTED_TYPES } from '@/lib/studio/types';
import type { StudioImplementedType } from '@/lib/studio/types';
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
  busyTypes?: Partial<Record<StudioImplementedType, boolean>>;
  onCreate: (type: StudioImplementedType) => void;
}) {
  return (
    <div className="studio-type-grid">
      {STUDIO_IMPLEMENTED_TYPES.map((type) => {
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
      <button
        type="button"
        className="studio-type-card is-soon"
        disabled
        title="Coming soon"
      >
        <StudioTypeIcon
          type="video_overview"
          className="studio-type-card-icon is-video_overview"
        />
        <span className="studio-type-card-label">{STUDIO_TYPE_LABELS.video_overview}</span>
        <span className="studio-type-card-soon">Coming soon</span>
      </button>
    </div>
  );
}
