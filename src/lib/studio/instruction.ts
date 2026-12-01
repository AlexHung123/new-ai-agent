export const INFOGRAPHIC_ORIENTATIONS = ['Landscape', 'Portrait', 'Square'] as const;
export type InfographicOrientation = (typeof INFOGRAPHIC_ORIENTATIONS)[number];

export const INFOGRAPHIC_DETAILS = ['Concise', 'Standard', 'Detailed'] as const;
export type InfographicDetail = (typeof INFOGRAPHIC_DETAILS)[number];

export const INFOGRAPHIC_STYLES = [
  'Auto-select',
  'Kawaii',
  'Clay',
  'Sketch note',
  'Anime',
  'Editorial',
  'Instructional',
  'Bento grid',
  'Bricks',
  'Scientific',
  'Professional',
] as const;
export type InfographicStyle = (typeof INFOGRAPHIC_STYLES)[number];

export const INFOGRAPHIC_LANGUAGES = [
  'English',
  '中文（繁體）',
  '中文（簡體）',
  '日本語',
] as const;

export const STUDIO_STAGE_LABELS: Record<string, string> = {
  pack_sources: 'Packing sources',
  blueprint: 'Writing blueprint',
  visual_prompt: 'Writing visual prompt',
  comfyui: 'Generating image',
  generate: 'Generating',
  validate: 'Validating',
  upload: 'Saving',
  tts: 'Speaking',
};

export type InfographicInstructionInput = {
  language: string;
  orientation: InfographicOrientation;
  visualStyle: string;
  detail: InfographicDetail;
  description?: string;
};

export type StudioCustomiseOptions = InfographicInstructionInput;

const CUSTOMISE_STORAGE_PREFIX = 'studioCustomise:';

/** Build the job.instruction block the Mac worker already parses. Layout only; no Comfy ratio strings. */
export function buildInfographicInstruction(
  input: InfographicInstructionInput,
): string {
  const lines = [
    `Language: ${input.language || 'English'}`,
    `Orientation: ${input.orientation || 'Square'}`,
    `Visual Style: ${input.visualStyle || 'Auto-select'}`,
    `Level of Detail: ${input.detail || 'Standard'}`,
  ];
  const description = (input.description || '').trim();
  if (description) lines.push(description);
  return lines.join('\n');
}

export function defaultLanguageFromLocale(locale?: string | null): string {
  const raw = (locale || '').trim().toLowerCase().replace(/_/g, '-');
  if (!raw) return 'English';
  if (raw === 'zh-cn' || raw === 'zh-sg' || raw === 'zh-hans' || raw.startsWith('zh-hans-')) {
    return '中文（簡體）';
  }
  if (
    raw === 'zh-tw' ||
    raw === 'zh-hk' ||
    raw === 'zh-mo' ||
    raw === 'zh-hant' ||
    raw.startsWith('zh-hant-') ||
    raw === 'zh'
  ) {
    return '中文（繁體）';
  }
  if (raw === 'ja' || raw.startsWith('ja-')) return '日本語';
  return 'English';
}

export function customiseStorageKey(type: string): string {
  return `${CUSTOMISE_STORAGE_PREFIX}${type}`;
}

export function defaultCustomiseOptions(locale?: string | null): StudioCustomiseOptions {
  return {
    language: defaultLanguageFromLocale(locale),
    orientation: 'Square',
    visualStyle: 'Auto-select',
    detail: 'Standard',
    description: '',
  };
}

function defaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCustomiseOptions(
  type: string,
  locale?: string | null,
  storage: Storage | null = defaultStorage(),
): StudioCustomiseOptions {
  const defaults = defaultCustomiseOptions(locale);
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(customiseStorageKey(type));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const language =
      typeof parsed.language === 'string' && parsed.language.trim()
        ? parsed.language
        : defaults.language;
    const orientation = INFOGRAPHIC_ORIENTATIONS.includes(
      parsed.orientation as InfographicOrientation,
    )
      ? (parsed.orientation as InfographicOrientation)
      : defaults.orientation;
    const visualStyle =
      typeof parsed.visualStyle === 'string' && parsed.visualStyle.trim()
        ? parsed.visualStyle
        : defaults.visualStyle;
    const detail = INFOGRAPHIC_DETAILS.includes(parsed.detail as InfographicDetail)
      ? (parsed.detail as InfographicDetail)
      : defaults.detail;
    const description =
      typeof parsed.description === 'string' ? parsed.description : '';
    return { language, orientation, visualStyle, detail, description };
  } catch {
    return defaults;
  }
}

export function saveCustomiseOptions(
  type: string,
  options: StudioCustomiseOptions,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(customiseStorageKey(type), JSON.stringify(options));
  } catch {
    // ignore quota / private mode
  }
}

export function studioStageLabel(stage?: string | null): string | null {
  if (!stage) return null;
  return STUDIO_STAGE_LABELS[stage] || stage.replace(/_/g, ' ');
}

export function sortStudioPins<T extends { path: string; library: string }>(
  pins: T[],
): T[] {
  return [...pins].sort((a, b) => {
    const library = a.library.localeCompare(b.library);
    if (library !== 0) return library;
    return a.path.localeCompare(b.path);
  });
}
