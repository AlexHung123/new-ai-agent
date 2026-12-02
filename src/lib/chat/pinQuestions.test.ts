import { describe, expect, it } from 'vitest';
import { questionLocaleFromLanguage, questionsFromPins } from './pinQuestions';

describe('pin questions', () => {
  it('maps zh-HK and zh-TW to Traditional Chinese', () => {
    expect(questionLocaleFromLanguage('zh-HK')).toBe('zh-Hant');
    expect(questionLocaleFromLanguage('zh-TW')).toBe('zh-Hant');
    expect(questionLocaleFromLanguage('en-US')).toBe('en');
  });

  it('returns no questions without pins', () => {
    expect(questionsFromPins([])).toEqual([]);
    expect(questionsFromPins('')).toEqual([]);
  });

  it('builds English questions even when the locale is Traditional Chinese', () => {
    const questions = questionsFromPins('private:policy/fees.md', {
      locale: 'zh-Hant',
    });
    expect(questions[0]).toContain('fees.md');
    expect(questions[0]).toMatch(/^Summarise the key points/);
    expect(questions.join('\n')).not.toMatch(/總結|建議問題|關鍵結論/);
    expect(questions).toHaveLength(3);
  });

  it('adds a follow-up when the last user message is present', () => {
    const questions = questionsFromPins(
      [
        { library: 'private', path: 'a.md' },
        { library: 'public', path: 'b.md' },
      ],
      { locale: 'en', lastUserMessage: 'What changed?' },
    );
    expect(questions.some((q) => q.includes('Compare the pinned sources'))).toBe(
      true,
    );
    expect(questions.some((q) => q.includes('last question'))).toBe(true);
    expect(questions.length).toBeLessThanOrEqual(4);
  });

  it('accepts a serialized knowledgeFolder string', () => {
    const questions = questionsFromPins('private:notes/alpha.md,public:spr', {
      locale: 'en',
    });
    expect(questions[0]).toMatch(/alpha\.md|notes/);
  });
});
