'use client';

import type { ReactNode } from 'react';
import type { StudioPhase1Type } from '@/lib/studio/types';

function InfographicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="13" width="4" height="8" rx="1" fill="currentColor" opacity="0.35" />
      <rect x="10" y="8" width="4" height="13" rx="1" fill="currentColor" opacity="0.65" />
      <rect x="17" y="4" width="4" height="17" rx="1" fill="currentColor" />
    </svg>
  );
}

function HtmlPosterIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

const CELLS: {
  type: StudioPhase1Type;
  label: string;
  icon: () => ReactNode;
}[] = [
  { type: 'infographic', label: 'Infographic', icon: InfographicIcon },
  { type: 'html_poster', label: 'HTML poster', icon: HtmlPosterIcon },
];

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
      {CELLS.map((cell) => {
        const Icon = cell.icon;
        const busy = Boolean(busyTypes?.[cell.type]);
        return (
          <button
            key={cell.type}
            type="button"
            className="studio-type-card"
            disabled={disabled || creating || busy}
            onClick={() => onCreate(cell.type)}
          >
            <span className={`studio-type-card-icon is-${cell.type}`}>
              <Icon />
            </span>
            <span className="studio-type-card-label">{cell.label}</span>
          </button>
        );
      })}
    </div>
  );
}
