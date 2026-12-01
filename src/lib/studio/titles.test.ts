import { describe, expect, it } from 'vitest';
import { studioDisplayTitle, STUDIO_TYPE_LABELS } from './titles';
import { studioDownloadFilename } from './artifacts';

describe('studioDisplayTitle', () => {
  it('strips a stored type prefix for list display', () => {
    expect(
      studioDisplayTitle('Infographic · 123/What is reCAPTCHA.docx'),
    ).toBe('123/What is reCAPTCHA.docx');
    expect(studioDisplayTitle('HTML poster · notes')).toBe('notes');
    expect(studioDisplayTitle('Slide deck · Deck')).toBe('Deck');
    expect(studioDisplayTitle('Audio overview · Briefing')).toBe('Briefing');
    expect(studioDisplayTitle('Report · Fees')).toBe('Fees');
  });

  it('leaves titles without a type prefix unchanged', () => {
    expect(studioDisplayTitle('Cloud native overview')).toBe(
      'Cloud native overview',
    );
    expect(studioDisplayTitle('Infographic')).toBe('Infographic');
    expect(studioDisplayTitle('Infographic · ')).toBe('Infographic ·');
  });

  it('falls back to Untitled when empty', () => {
    expect(studioDisplayTitle('')).toBe('Untitled');
    expect(studioDisplayTitle('   ')).toBe('Untitled');
    expect(studioDisplayTitle(null)).toBe('Untitled');
    expect(studioDisplayTitle(undefined)).toBe('Untitled');
  });

  it('does not change download filenames that use the stored title', () => {
    const stored = 'Infographic · 123/What is reCAPTCHA.docx';
    expect(studioDisplayTitle(stored)).toBe('123/What is reCAPTCHA.docx');
    expect(
      studioDownloadFilename({ id: '1', type: 'infographic', title: stored }),
    ).toBe('Infographic · 123_What is reCAPTCHA.docx.png');
  });

  it('covers every known Studio type label', () => {
    expect(STUDIO_TYPE_LABELS.infographic).toBe('Infographic');
    expect(STUDIO_TYPE_LABELS.html_poster).toBe('HTML poster');
    expect(STUDIO_TYPE_LABELS.slides).toBe('Slide deck');
    expect(STUDIO_TYPE_LABELS.video_overview).toBe('Video overview');
    for (const label of Object.values(STUDIO_TYPE_LABELS)) {
      expect(studioDisplayTitle(`${label} · Source path`)).toBe('Source path');
    }
  });
});
