import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readHtmlPage } from './store';
import {
  POSTER_HTML_MAX_CHARS,
  newHtmlPageId,
  savePosterHtml,
} from './savePoster';

describe('savePosterHtml', () => {
  const prev = process.env.HTML_PAGES_ROOT;
  let root: string | undefined;

  afterEach(() => {
    if (prev === undefined) delete process.env.HTML_PAGES_ROOT;
    else process.env.HTML_PAGES_ROOT = prev;
    if (root) rmSync(root, { recursive: true, force: true });
  });

  function withRoot() {
    root = mkdtempSync(join(tmpdir(), 'poster-'));
    process.env.HTML_PAGES_ROOT = root;
  }

  it('saves a self-contained poster and returns an html-pages href', () => {
    withRoot();
    const result = savePosterHtml({
      userId: '42',
      html: '<!DOCTYPE html><html><body><div class="poster">Hello</div></body></html>',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.href).toMatch(/^\/itms\/ai\/api\/html-pages\/[a-z0-9]+$/);
    expect(isHtmlPageIdLike(result.pageId)).toBe(true);
    expect(readHtmlPage({ userId: '42', pageId: result.pageId })).toContain(
      'Hello',
    );
  });

  it('rejects empty HTML, remote assets, and oversized documents', () => {
    withRoot();
    expect(savePosterHtml({ userId: '42', html: '   ' }).ok).toBe(false);
    expect(
      savePosterHtml({
        userId: '42',
        html: '<html><script src="https://cdn.example/chart.js"></script></html>',
      }).ok,
    ).toBe(false);
    expect(
      savePosterHtml({
        userId: '42',
        html: `<html><body>${'x'.repeat(POSTER_HTML_MAX_CHARS)}</body></html>`,
      }).ok,
    ).toBe(false);
  });

  it('newHtmlPageId is a valid html page id', () => {
    expect(isHtmlPageIdLike(newHtmlPageId())).toBe(true);
  });
});

function isHtmlPageIdLike(pageId: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(pageId);
}
