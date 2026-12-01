import { randomBytes } from 'node:crypto';
import { htmlPageHref } from './pageLink';
import { saveHtmlPage } from './store';

export const POSTER_HTML_MAX_CHARS = 200_000;

export type SavePosterResult =
  | { ok: true; pageId: string; href: string }
  | { ok: false; error: string };

const HTMLISH =
  /<(?:!DOCTYPE|html|body|div|section|style|header|article)\b/i;

const REMOTE_TAG =
  /<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*["']\s*(?:https?:|\/\/)/i;

const REMOTE_CSS = /url\(\s*["']?(?:https?:|\/\/)/i;

export function newHtmlPageId(): string {
  return randomBytes(8).toString('hex');
}

export function hasRemotePosterAsset(html: string): boolean {
  return REMOTE_TAG.test(html) || REMOTE_CSS.test(html);
}

export function savePosterHtml(opts: {
  userId: string;
  html: string;
  pageId?: string;
}): SavePosterResult {
  const html = (opts.html || '').trim();
  if (!html) return { ok: false, error: 'HTML is empty' };
  if (html.length > POSTER_HTML_MAX_CHARS) {
    return {
      ok: false,
      error: `HTML exceeds ${POSTER_HTML_MAX_CHARS} characters`,
    };
  }
  if (!HTMLISH.test(html)) {
    return {
      ok: false,
      error: 'Pass a complete HTML document, not Markdown or plain text',
    };
  }
  if (hasRemotePosterAsset(html)) {
    return {
      ok: false,
      error:
        'Poster HTML must be self-contained: no remote scripts, styles, fonts, or images. Inline CSS and use no CDN.',
    };
  }
  const pageId = opts.pageId || newHtmlPageId();
  saveHtmlPage({ userId: opts.userId, pageId, html });
  return { ok: true, pageId, href: htmlPageHref(pageId) };
}
