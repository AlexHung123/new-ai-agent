'use client';

import type { ReactNode } from 'react';
import type { StudioImplementedType } from '@/lib/studio/types';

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

function ReportIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function QuizIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M9.5 10a2.5 2.5 0 1 1 4.3 1.7C13 12.6 12 13.2 12 14.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" />
    </svg>
  );
}

function FlashcardsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="5" y="7" width="14" height="11" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <rect x="7" y="5" width="14" height="11" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
    </svg>
  );
}

function MindMapIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M12 9V5M12 15v4M9 12H5M15 12h4M8 8l-2-2M16 8l2-2M8 16l-2 2M16 16l2 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function AudioIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M8 10v4M12 7v10M16 10v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="4" y="5" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function SlidesIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 20h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="6" width="13" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 10l5-2.5v9L16 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

const CELLS: {
  type: StudioImplementedType;
  label: string;
  icon: () => ReactNode;
}[] = [
  { type: 'infographic', label: 'Infographic', icon: InfographicIcon },
  { type: 'html_poster', label: 'HTML poster', icon: HtmlPosterIcon },
  { type: 'report', label: 'Report', icon: ReportIcon },
  { type: 'quiz', label: 'Quiz', icon: QuizIcon },
  { type: 'flashcards', label: 'Flashcards', icon: FlashcardsIcon },
  { type: 'mind_map', label: 'Mind map', icon: MindMapIcon },
  { type: 'audio_overview', label: 'Audio overview', icon: AudioIcon },
  { type: 'slides', label: 'Slide deck', icon: SlidesIcon },
];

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
      <button
        type="button"
        className="studio-type-card is-soon"
        disabled
        title="Coming soon"
      >
        <span className="studio-type-card-icon is-video_overview">
          <VideoIcon />
        </span>
        <span className="studio-type-card-label">Video overview</span>
        <span className="studio-type-card-soon">Coming soon</span>
      </button>
    </div>
  );
}
