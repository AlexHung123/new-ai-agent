import { Document } from '@langchain/core/documents';
import {
  parseKnowledgePin,
  type KnowledgeLibrary,
  type KnowledgePin,
} from '@/lib/knowledge/library';

export type CitationRef = {
  n: number;
  title: string;
  path?: string;
  library?: KnowledgeLibrary;
  fromLine?: number;
  pageContent?: string;
  url?: string;
};

/** Bare [n] marks that are not markdown links or images. */
export const CITATION_MARK_RE = /(^|[^[!])\[(\d+)\](?!\()/g;

export function extractCitationNumbers(text: string): number[] {
  const found = new Set<number>();
  const re = new RegExp(CITATION_MARK_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    found.add(Number(match[2]));
  }
  return [...found].sort((a, b) => a - b);
}

export function injectCitationMarkup(text: string): string {
  return text.replace(
    new RegExp(CITATION_MARK_RE.source, 'g'),
    '$1<citation n="$2"></citation>',
  );
}

/** Footnotes such as `[1] private:notes/foo.md` or `[1]: public:policy/a.md`. */
export function parseCitationFootnotes(text: string): Map<number, KnowledgePin> {
  const map = new Map<number, KnowledgePin>();
  const re = /\[(\d+)\]:?\s+((?:private|public):[^\s\]]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const pin = parseKnowledgePin(match[2].trim());
    if (pin) map.set(Number(match[1]), pin);
  }
  return map;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  if (value && typeof value === 'object') {
    const rec = value as { lines?: { from?: unknown }; from?: unknown };
    return asNumber(rec.lines?.from ?? rec.from);
  }
  return undefined;
}

export function sourceToCitation(doc: Document, n: number): CitationRef {
  const md = (doc.metadata || {}) as Record<string, unknown>;
  const rawPath = String(
    md.path || md.source || md.relpath || md.file_path || md.relative_path || '',
  ).trim();
  const pin = parseKnowledgePin(rawPath);
  const library =
    md.library === 'public' || md.library === 'private'
      ? md.library
      : pin?.library;
  const path =
    pin?.path ||
    rawPath.replace(/^(?:private|public):/, '') ||
    undefined;
  const title = String(
    md.title ||
      md.original_filename ||
      path ||
      (typeof doc.pageContent === 'string' ? doc.pageContent.slice(0, 40) : '') ||
      `Source ${n}`,
  );
  const url = typeof md.url === 'string' && md.url.trim() ? md.url.trim() : undefined;
  return {
    n,
    title,
    path: path || undefined,
    library,
    fromLine: asNumber(md.from_line ?? md.fromLine ?? md.loc),
    pageContent: typeof doc.pageContent === 'string' ? doc.pageContent : undefined,
    url,
  };
}

export function pinToCitation(pin: KnowledgePin, n: number): CitationRef {
  const name = pin.title || pin.path.split('/').filter(Boolean).pop() || pin.path;
  return {
    n,
    title: name,
    path: pin.path,
    library: pin.library,
  };
}

export function resolveCitation(
  n: number,
  sources: Document[] = [],
  pins: KnowledgePin[] = [],
  footnotes?: Map<number, KnowledgePin>,
): CitationRef {
  const doc = sources[n - 1];
  if (doc) return sourceToCitation(doc, n);
  const footnote = footnotes?.get(n);
  if (footnote) return pinToCitation(footnote, n);
  const pin = pins[n - 1 - sources.length] ?? pins[n - 1];
  if (pin) return pinToCitation(pin, n);
  return { n, title: `Source ${n}` };
}

export function resolveCitations(
  text: string,
  sources: Document[] = [],
  pins: KnowledgePin[] = [],
): Map<number, CitationRef> {
  const footnotes = parseCitationFootnotes(text);
  const map = new Map<number, CitationRef>();
  for (const n of extractCitationNumbers(text)) {
    map.set(n, resolveCitation(n, sources, pins, footnotes));
  }
  return map;
}

export function knowledgeDocumentUrl(ref: CitationRef): string | null {
  if (!ref.path) return null;
  const params = new URLSearchParams({ path: ref.path });
  if (ref.library) params.set('library', ref.library);
  if (ref.fromLine != null) params.set('from_line', String(ref.fromLine));
  return `/itms/ai/api/knowledge/documents?${params.toString()}`;
}
