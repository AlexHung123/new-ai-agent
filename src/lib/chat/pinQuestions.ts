import { knowledgeFolderDisplayName } from '@/lib/knowledge/folderDisplayName';
import {
  parseKnowledgePins,
  type KnowledgePin,
} from '@/lib/knowledge/library';

export type QuestionLocale = 'en' | 'zh-Hant';

export function questionLocaleFromLanguage(lang?: string | null): QuestionLocale {
  const value = (lang || '').trim().toLowerCase().replace(/_/g, '-');
  if (
    value === 'zh' ||
    value.startsWith('zh-hant') ||
    value.startsWith('zh-hk') ||
    value.startsWith('zh-tw')
  ) {
    return 'zh-Hant';
  }
  return 'en';
}

function pinLabel(pin: KnowledgePin): string {
  const fallback = pin.path.split('/').filter(Boolean).pop() || pin.path || pin.library;
  return knowledgeFolderDisplayName(pin.path, pin.title || fallback);
}

function unique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function questionsFromPins(
  pins: KnowledgePin[] | string,
  options?: {
    locale?: QuestionLocale | string;
    lastUserMessage?: string;
  },
): string[] {
  const list = typeof pins === 'string' ? parseKnowledgePins(pins) : pins;
  if (!list.length) return [];
  // Suggested questions stay in English even when the UI locale is Chinese.
  const names = list.slice(0, 3).map(pinLabel);
  const out: string[] = [];
  if (names[0]) out.push(`Summarise the key points in “${names[0]}”`);
  if (names[0]) out.push(`What conclusions stand out in “${names[0]}”?`);
  if (names.length > 1) out.push('Compare the pinned sources and list similarities and differences');
  else if (names[0]) out.push(`List action items from “${names[0]}”`);
  if (options?.lastUserMessage?.trim()) {
    out.push('Using the pinned sources, add more detail on the last question');
  }
  return unique(out).slice(0, 4);
}
