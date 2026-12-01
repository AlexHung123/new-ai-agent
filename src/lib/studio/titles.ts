import { type StudioType } from './types';

export const STUDIO_TYPE_LABELS: Record<StudioType, string> = {
  infographic: 'Infographic',
  html_poster: 'HTML poster',
  report: 'Report',
  quiz: 'Quiz',
  flashcards: 'Flashcards',
  mind_map: 'Mind map',
  audio_overview: 'Audio overview',
  slides: 'Slide deck',
  video_overview: 'Video overview',
};

const TYPE_PREFIXES = Object.values(STUDIO_TYPE_LABELS).sort(
  (a, b) => b.length - a.length,
);

/** List/display title only. Does not rewrite stored sqlite or Dochub titles. */
export function studioDisplayTitle(title?: string | null): string {
  const raw = (title || '').trim();
  if (!raw) return 'Untitled';
  for (const label of TYPE_PREFIXES) {
    const prefix = `${label} · `;
    if (raw.startsWith(prefix)) {
      const rest = raw.slice(prefix.length).trim();
      if (rest) return rest;
    }
  }
  return raw;
}
