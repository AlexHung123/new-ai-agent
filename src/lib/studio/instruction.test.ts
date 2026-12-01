import { describe, expect, it } from 'vitest';
import {
  INFOGRAPHIC_LANGUAGES,
  INFOGRAPHIC_STYLES,
  buildInfographicInstruction,
  defaultLanguageFromLocale,
  loadCustomiseOptions,
  saveCustomiseOptions,
  sortStudioPins,
  studioStageLabel,
} from './instruction';

describe('buildInfographicInstruction', () => {
  it('writes Language/Orientation/Style/Detail lines for the Mac worker', () => {
    const text = buildInfographicInstruction({
      language: 'English',
      orientation: 'Landscape',
      visualStyle: 'Clay',
      detail: 'Detailed',
      description: 'Focus on the quarterly controls.',
    });
    expect(text).toBe(
      [
        'Language: English',
        'Orientation: Landscape',
        'Visual Style: Clay',
        'Level of Detail: Detailed',
        'Focus on the quarterly controls.',
      ].join('\n'),
    );
    expect(text).not.toMatch(/\d+:\d+/);
    expect(text).not.toMatch(/1:1 \(Square\)/);
    expect(text).not.toMatch(/aspect_ratio/i);
    expect(text).not.toMatch(/ResolutionSelector/);
  });

  it('defaults to Square layout guidance without a Comfy selector string', () => {
    const text = buildInfographicInstruction({
      language: 'English',
      orientation: 'Square',
      visualStyle: 'Auto-select',
      detail: 'Standard',
    });
    expect(text).toContain('Orientation: Square');
    expect(text).not.toContain('1:1 (Square)');
  });

  it('includes the eleven named visual styles and Traditional/Simplified Chinese', () => {
    expect(INFOGRAPHIC_STYLES).toEqual([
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
    ]);
    expect(INFOGRAPHIC_LANGUAGES).toEqual([
      'English',
      '中文（繁體）',
      '中文（簡體）',
      '日本語',
    ]);
  });
});

describe('defaultLanguageFromLocale', () => {
  it('maps zh-HK and zh-TW to Traditional Chinese and zh-CN to Simplified', () => {
    expect(defaultLanguageFromLocale('zh-HK')).toBe('中文（繁體）');
    expect(defaultLanguageFromLocale('zh-TW')).toBe('中文（繁體）');
    expect(defaultLanguageFromLocale('zh-CN')).toBe('中文（簡體）');
    expect(defaultLanguageFromLocale('ja-JP')).toBe('日本語');
    expect(defaultLanguageFromLocale('en-US')).toBe('English');
    expect(defaultLanguageFromLocale(undefined)).toBe('English');
  });
});

describe('customise option memory and helpers', () => {
  function memoryStorage(): Storage {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      clear() {
        data.clear();
      },
      getItem(key: string) {
        return data.has(key) ? data.get(key)! : null;
      },
      key(index: number) {
        return [...data.keys()][index] ?? null;
      },
      removeItem(key: string) {
        data.delete(key);
      },
      setItem(key: string, value: string) {
        data.set(key, value);
      },
    };
  }

  it('remembers last customise options per type', () => {
    const storage = memoryStorage();
    saveCustomiseOptions(
      'infographic',
      {
        language: '中文（繁體）',
        orientation: 'Portrait',
        visualStyle: 'Editorial',
        detail: 'Concise',
        description: 'Emphasise the timeline.',
      },
      storage,
    );
    const loaded = loadCustomiseOptions('infographic', 'en-US', storage);
    expect(loaded.language).toBe('中文（繁體）');
    expect(loaded.orientation).toBe('Portrait');
    expect(loaded.visualStyle).toBe('Editorial');
    expect(loaded.description).toBe('Emphasise the timeline.');
    const other = loadCustomiseOptions('html_poster', 'en-US', storage);
    expect(other.language).toBe('English');
    expect(other.visualStyle).toBe('Auto-select');
  });

  it('sorts pins by library then path and labels known stages', () => {
    expect(
      sortStudioPins([
        { library: 'private', path: 'writing/b.pptx' },
        { library: 'private', path: 'writing/a.pptx' },
        { library: 'public', path: 'notes' },
      ]).map((pin) => `${pin.library}:${pin.path}`),
    ).toEqual([
      'private:writing/a.pptx',
      'private:writing/b.pptx',
      'public:notes',
    ]);
    expect(studioStageLabel('visual_prompt')).toBe('Writing visual prompt');
    expect(studioStageLabel('pack_sources')).toBe('Packing sources');
    expect(studioStageLabel('comfyui')).toBe('Generating image');
  });
});
