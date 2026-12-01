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
  const locale: QuestionLocale =
    options?.locale === 'zh-Hant' || options?.locale === 'en'
      ? options.locale
      : questionLocaleFromLanguage(options?.locale);
  const names = list.slice(0, 3).map(pinLabel);
  const out: string[] = [];
  if (locale === 'zh-Hant') {
    if (names[0]) out.push(`總結「${names[0]}」的重點`);
    if (names[0]) out.push(`「${names[0]}」裡有哪些關鍵結論？`);
    if (names.length > 1) out.push('比較已釘選的來源，列出異同');
    else if (names[0]) out.push(`從「${names[0]}」整理待辦或行動項目`);
    if (options?.lastUserMessage?.trim()) {
      out.push('根據已釘選來源，補充說明剛才的問題');
    }
  } else {
    if (names[0]) out.push(`Summarise the key points in “${names[0]}”`);
    if (names[0]) out.push(`What conclusions stand out in “${names[0]}”?`);
    if (names.length > 1) out.push('Compare the pinned sources and list similarities and differences');
    else if (names[0]) out.push(`List action items from “${names[0]}”`);
    if (options?.lastUserMessage?.trim()) {
      out.push('Using the pinned sources, add more detail on the last question');
    }
  }
  return unique(out).slice(0, 4);
}
