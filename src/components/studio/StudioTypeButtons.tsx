'use client';

import type { StudioPhase1Type } from '@/lib/studio/types';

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
    <div className="studio-type-buttons">
      <button
        type="button"
        className="studio-type-button"
        disabled={disabled || creating || Boolean(busyTypes?.infographic)}
        onClick={() => onCreate('infographic')}
      >
        Infographic
      </button>
      <button
        type="button"
        className="studio-type-button"
        disabled={disabled || creating || Boolean(busyTypes?.html_poster)}
        onClick={() => onCreate('html_poster')}
      >
        HTML poster
      </button>
    </div>
  );
}
