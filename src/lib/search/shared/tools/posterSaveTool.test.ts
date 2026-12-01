import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runWithWritingTurn } from '../runtime/writingTurnContext';
import { createPosterSaveTool } from './posterSaveTool';

function textOf(result: { content: Array<{ type?: string; text?: string }> }): string {
  const first = result.content[0];
  return first && 'text' in first ? String(first.text) : '';
}

const writingCtx = {
  userId: '42',
  pin: null,
  mentionedDocuments: [] as [],
  tree: null,
};

describe('createPosterSaveTool', () => {
  const prev = process.env.HTML_PAGES_ROOT;
  let root: string | undefined;

  afterEach(() => {
    if (prev === undefined) delete process.env.HTML_PAGES_ROOT;
    else process.env.HTML_PAGES_ROOT = prev;
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it('saves HTML for the bound writing user and returns the page href', async () => {
    root = mkdtempSync(join(tmpdir(), 'poster-tool-'));
    process.env.HTML_PAGES_ROOT = root;
    const tool = createPosterSaveTool();
    expect(tool.name).toBe('poster_save');
    expect(tool.label).toBe('Save poster');
    const result = await runWithWritingTurn(writingCtx, () =>
      tool.execute('t1', {
        html: '<html><body><section>Poster</section></body></html>',
      }),
    );
    expect(result.details).toMatchObject({ ok: true });
    const text = textOf(result);
    expect(text).toMatch(/\/itms\/ai\/api\/html-pages\//);
    expect(text).toMatch(/markdown link/i);
  });

  it('errors when no writing user is bound', async () => {
    const tool = createPosterSaveTool();
    const result = await tool.execute('t1', {
      html: '<html><body>x</body></html>',
    });
    expect(result.details).toMatchObject({ ok: false });
    expect(textOf(result)).toMatch(/user/i);
  });
});
