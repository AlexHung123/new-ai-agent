export const DEFAULT_STUDIO_BASE_URL = 'http://192.168.1.56/studio';
export const DEFAULT_STUDIO_TIMEOUT_MS = 60_000;
export const DEFAULT_STUDIO_JOB_TIMEOUT_MS = 900_000;
export const STUDIO_UNAVAILABLE_MESSAGE = 'Studio is unavailable.';

export const STUDIO_TYPES = [
  'infographic',
  'html_poster',
  'mind_map',
  'quiz',
  'slides',
  'audio_overview',
  'video_overview',
  'report',
  'flashcards',
] as const;
export type StudioType = (typeof STUDIO_TYPES)[number];
export const STUDIO_PHASE1_TYPES = ['infographic', 'html_poster'] as const;
export type StudioPhase1Type = (typeof STUDIO_PHASE1_TYPES)[number];
/** Shown as disabled "Coming soon" pills. Backend/API may still implement these. */
export const STUDIO_COMING_SOON_TYPES = [
  'report',
  'quiz',
  'flashcards',
  'mind_map',
  'audio_overview',
  'slides',
  'video_overview',
] as const;
export type StudioComingSoonType = (typeof STUDIO_COMING_SOON_TYPES)[number];
export const STUDIO_IMPLEMENTED_TYPES = [
  'infographic',
  'html_poster',
  'report',
  'quiz',
  'flashcards',
  'mind_map',
  'audio_overview',
  'slides',
] as const;
export type StudioImplementedType = (typeof STUDIO_IMPLEMENTED_TYPES)[number];
export function isStudioImplementedType(
  value: string,
): value is StudioImplementedType {
  return (STUDIO_IMPLEMENTED_TYPES as readonly string[]).includes(value);
}

export type StudioPin = { library: 'private' | 'public'; path: string };

export type StudioJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type StudioJob = {
  id: string;
  type: StudioType;
  status: StudioJobStatus;
  item_id: string;
  chat_id: string;
  created_at: string;
  stage?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
  last_error?: string | null;
  files_packed?: number | null;
  files_total?: number | null;
};

export type StudioItem = {
  id: string;
  type: StudioType;
  title: string;
  status: StudioJobStatus;
  stage?: string | null;
  job_id?: string | null;
  chat_id: string;
  source_count: number;
  files_packed?: number | null;
  files_total?: number | null;
  pins: StudioPin[];
  content_type?: string | null;
  relative_path?: string | null;
  created_at: string;
  updated_at: string;
  last_error?: string | null;
  instruction?: string | null;
};

export type StudioConfig = {
  enabled: boolean;
  baseUrl: string;
  timeoutMs: number;
  jobTimeoutMs: number;
};
