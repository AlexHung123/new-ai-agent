import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(__dirname, ...parts), 'utf8');
}

describe('chat citation and note UI contracts', () => {
  it('renders [n] marks as pills that open a Dochub passage dialog', () => {
    const box = readSrc('../../components/MessageBox.tsx');
    const pill = readSrc('../../components/CitationPill.tsx');
    const dialog = readSrc('../../components/CitationPassageDialog.tsx');
    expect(box).toMatch(/injectCitationMarkup/);
    expect(box).toMatch(/CitationPassageDialog/);
    expect(box).toMatch(/\/v1\/documents|knowledge\/documents|knowledgeDocumentUrl|resolveCitations/);
    expect(pill).toMatch(/aria-label=\{`Open source \$\{num\}`\}/);
    expect(dialog).toMatch(/\/itms\/ai\/api\/knowledge\/documents|knowledgeDocumentUrl/);
  });

  it('keeps citation marks in displayed assistant text', () => {
    const chat = readSrc('../hooks/useChat.tsx');
    expect(chat).toMatch(/Keep \[n\] marks in the displayed message/);
    expect(chat).not.toMatch(
      /processedMessage = processedMessage\.replace\(bareNumberCiteRegex/,
    );
  });

  it('suggests pin-scoped questions in empty chat and after a turn', () => {
    const empty = readSrc('../../components/EmptyChat.tsx');
    const box = readSrc('../../components/MessageBox.tsx');
    const chat = readSrc('../hooks/useChat.tsx');
    const actions = readSrc('../actions.ts');
    const mw = readSrc('../../middleware.ts');
    expect(empty).toMatch(/questionsFromPins/);
    expect(empty).toMatch(/SuggestedQuestions/);
    expect(box).toMatch(/section\.suggestions/);
    expect(box).toMatch(/SuggestedQuestions/);
    expect(chat).toMatch(/getSuggestions\(/);
    expect(chat).toMatch(/knowledgeFolderRef\.current/);
    expect(actions).toMatch(/knowledgeFolder/);
    expect(actions).toMatch(/getAuthHeaders/);
    expect(mw).toMatch(/['"]\/api\/suggestions['"]/);
    const matcher = mw.slice(mw.indexOf('matcher:'));
    expect(matcher).toMatch(/['"]\/api\/suggestions['"]/);
  });

  it('saves a note through the existing knowledge files upload', () => {
    const save = readSrc('../../components/SaveToNote.tsx');
    const box = readSrc('../../components/MessageBox.tsx');
    expect(box).toMatch(/SaveToNote/);
    expect(save).toMatch(/uploadKnowledgeFile/);
    expect(save).toMatch(/\/itms\/ai\/api\/knowledge\/files/);
    expect(save).toMatch(/noteRelativePath/);
    expect(save).toMatch(/noteBodyFromContent/);
    expect(save).toMatch(/library: 'private'/);
  });

  it('does not add unused message thumbs', () => {
    const box = readSrc('../../components/MessageBox.tsx');
    expect(box).not.toMatch(/ThumbsUp|ThumbsDown|thumbs-up|thumbs-down/);
  });

  it('keeps the suggested-questions heading and pin questions in English', () => {
    const suggested = readSrc('../../components/SuggestedQuestions.tsx');
    const empty = readSrc('../../components/EmptyChat.tsx');
    const route = readSrc('../../app/api/suggestions/route.ts');
    expect(suggested).toMatch(/Suggested questions/);
    expect(suggested).not.toMatch(/建議問題/);
    expect(empty).toMatch(/questionsFromPins\(knowledgeFolder\)/);
    expect(route).toMatch(/locale: 'en'/);
  });
});
