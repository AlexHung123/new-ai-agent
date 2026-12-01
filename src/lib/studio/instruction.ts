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
] as const;
export type InfographicStyle = (typeof INFOGRAPHIC_STYLES)[number];

export const INFOGRAPHIC_LANGUAGES = [
  'English',
  '繁體中文',
  '简体中文',
  '日本語',
] as const;

export type InfographicInstructionInput = {
  language: string;
  orientation: InfographicOrientation;
  visualStyle: string;
  detail: InfographicDetail;
  description?: string;
};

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
