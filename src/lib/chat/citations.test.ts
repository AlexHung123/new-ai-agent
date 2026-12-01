import { Document } from '@langchain/core/documents';
import { describe, expect, it } from 'vitest';
import {
  extractCitationNumbers,
  injectCitationMarkup,
  knowledgeDocumentUrl,
  parseCitationFootnotes,
  resolveCitation,
  resolveCitations,
  sourceToCitation,
} from './citations';

describe('citations', () => {
  it('extracts bare [n] marks and ignores markdown links', () => {
    const text = 'See [1] and [2] plus [a link](https://example.com) and ![3](img.png).';
    expect(extractCitationNumbers(text)).toEqual([1, 2]);
  });

  it('injects citation markup without rewriting links', () => {
    const text = 'Claim [1]. See [doc](https://x.test).';
    expect(injectCitationMarkup(text)).toBe(
      'Claim <citation n="1"></citation>. See [doc](https://x.test).',
    );
  });

  it('parses footnote paths for Dochub lookup', () => {
    const footnotes = parseCitationFootnotes(
      'Answer [1].\n\n[1] private:notes/alpha.md\n[2]: public:policy/beta.md',
    );
    expect(footnotes.get(1)).toEqual({
      library: 'private',
      path: 'notes/alpha.md',
    });
    expect(footnotes.get(2)).toEqual({
      library: 'public',
      path: 'policy/beta.md',
    });
  });

  it('maps source metadata onto a Dochub document request', () => {
    const doc = new Document({
      pageContent: 'The passage about fees.',
      metadata: {
        title: 'Fee policy',
        path: 'private:policy/fees.md',
        library: 'private',
        from_line: 12,
      },
    });
    const ref = sourceToCitation(doc, 1);
    expect(ref).toMatchObject({
      n: 1,
      title: 'Fee policy',
      path: 'policy/fees.md',
      library: 'private',
      fromLine: 12,
      pageContent: 'The passage about fees.',
    });
    expect(knowledgeDocumentUrl(ref)).toBe(
      '/itms/ai/api/knowledge/documents?path=policy%2Ffees.md&library=private&from_line=12',
    );
  });

  it('falls back from sources to footnotes then pins', () => {
    const sources = [
      new Document({
        pageContent: 'A',
        metadata: { path: 'private:a.md', title: 'A' },
      }),
    ];
    const pins = [{ library: 'private' as const, path: 'notes/z.md', title: 'Z' }];
    const footnotes = parseCitationFootnotes('[3] public:shared/c.md');
    expect(resolveCitation(1, sources, pins, footnotes).title).toBe('A');
    expect(resolveCitation(2, sources, pins, footnotes)).toMatchObject({
      path: 'notes/z.md',
      library: 'private',
    });
    expect(resolveCitation(3, sources, pins, footnotes)).toMatchObject({
      path: 'shared/c.md',
      library: 'public',
    });
  });

  it('resolves every mark in a message', () => {
    const map = resolveCitations('Use [1] and [2].', [], [
      { library: 'private', path: 'one.md' },
      { library: 'public', path: 'two.md' },
    ]);
    expect([...map.keys()]).toEqual([1, 2]);
    expect(map.get(2)?.path).toBe('two.md');
  });
});
