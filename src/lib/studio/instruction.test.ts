import { describe, expect, it } from 'vitest';
import { buildInfographicInstruction } from './instruction';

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
});
