import { describe, expect, it } from 'vitest';
import {
  parseAudioScript,
  parseFlashcards,
  parseMindMap,
  parseQuiz,
  parseSlides,
  studioDownloadFilename,
} from './artifacts';

describe('studio artifact parsers', () => {
  it('parses a quiz and maps a string answer to an index', () => {
    const data = parseQuiz(
      JSON.stringify({
        title: 'Check',
        questions: [
          {
            question: 'Capital of France?',
            choices: ['Paris', 'Lyon'],
            answer: 'Paris',
            explanation: 'It is Paris.',
          },
        ],
      }),
    );
    expect(data?.questions[0].answer).toBe(0);
    expect(data?.questions[0].explanation).toBe('It is Paris.');
  });

  it('parses flashcards, mind maps, audio scripts and slides', () => {
    expect(
      parseFlashcards(
        JSON.stringify({ cards: [{ front: 'Term', back: 'Definition' }] }),
      )?.cards,
    ).toEqual([{ front: 'Term', back: 'Definition' }]);

    const map = parseMindMap(
      JSON.stringify({
        title: 'Map',
        root: { label: 'Root', children: [{ label: 'Child', children: [] }] },
      }),
    );
    expect(map?.root.children[0].label).toBe('Child');

    const audio = parseAudioScript(
      JSON.stringify({
        hosts: [
          { id: 'A', name: 'Ada' },
          { id: 'B', name: 'Ben' },
        ],
        lines: [
          { host: 'A', text: 'Hello' },
          { host: 'B', text: 'Hi' },
        ],
      }),
    );
    expect(audio?.lines).toHaveLength(2);

    const slides = parseSlides(
      JSON.stringify({
        title: 'Deck',
        slides: [{ title: 'One', bullets: ['Point'], body: '', notes: '' }],
      }),
    );
    expect(slides?.slides[0].title).toBe('One');
  });

  it('chooses download filenames by type', () => {
    expect(
      studioDownloadFilename({ id: '1', type: 'infographic', title: 'Chart' }),
    ).toBe('Chart.png');
    expect(
      studioDownloadFilename({ id: '1', type: 'report', title: 'Guide' }),
    ).toBe('Guide.md');
    expect(
      studioDownloadFilename({ id: '1', type: 'quiz', title: 'Check' }),
    ).toBe('Check.json');
    expect(
      studioDownloadFilename({ id: '1', type: 'html_poster', title: 'Poster' }),
    ).toBe('Poster.html');
  });
});
