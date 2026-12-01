export type QuizQuestion = {
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
};

export type QuizData = {
  title: string;
  questions: QuizQuestion[];
};

export type Flashcard = { front: string; back: string };

export type FlashcardsData = {
  title: string;
  cards: Flashcard[];
};

export type MindMapNode = {
  label: string;
  children: MindMapNode[];
};

export type MindMapData = {
  title: string;
  root: MindMapNode;
};

export type AudioHost = { id: string; name: string };
export type AudioLine = { host: string; text: string };

export type AudioScriptData = {
  title: string;
  hosts: AudioHost[];
  lines: AudioLine[];
};

export type Slide = {
  title: string;
  bullets: string[];
  notes: string;
  body: string;
};

export type SlidesData = {
  title: string;
  slides: Slide[];
};

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const raw = fenced ? fenced[1] : trimmed;
  try {
    const data = JSON.parse(raw) as unknown;
    return data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function parseQuiz(text: string): QuizData | null {
  const data = parseJsonObject(text);
  const questionsRaw = data?.questions;
  if (!Array.isArray(questionsRaw) || questionsRaw.length < 1) return null;
  const questions: QuizQuestion[] = [];
  for (const raw of questionsRaw) {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    const question = asString(rec.question || rec.prompt);
    const choicesRaw = rec.choices || rec.options;
    if (!question || !Array.isArray(choicesRaw) || choicesRaw.length < 2) return null;
    const choices = choicesRaw.map((item) => asString(item));
    if (choices.some((item) => !item)) return null;
    let answer: unknown = rec.answer ?? rec.correct ?? 0;
    if (typeof answer === 'string' && /^\d+$/.test(answer.trim())) {
      answer = Number(answer.trim());
    }
    if (typeof answer === 'string') {
      const index = choices.indexOf(answer.trim());
      answer = index >= 0 ? index : 0;
    }
    if (typeof answer !== 'number' || answer < 0 || answer >= choices.length) {
      return null;
    }
    questions.push({
      question,
      choices,
      answer,
      explanation: asString(rec.explanation),
    });
  }
  return { title: asString(data?.title) || 'Quiz', questions };
}

export function parseFlashcards(text: string): FlashcardsData | null {
  const data = parseJsonObject(text);
  const cardsRaw = data?.cards || data?.flashcards;
  if (!Array.isArray(cardsRaw) || cardsRaw.length < 1) return null;
  const cards: Flashcard[] = [];
  for (const raw of cardsRaw) {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    const front = asString(rec.front || rec.term || rec.question);
    const back = asString(rec.back || rec.definition || rec.answer);
    if (!front || !back) return null;
    cards.push({ front, back });
  }
  return { title: asString(data?.title) || 'Flashcards', cards };
}

function parseMindNode(raw: unknown, depth = 0): MindMapNode | null {
  if (depth > 8 || !raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const label = asString(rec.label || rec.title || rec.name);
  if (!label) return null;
  const children: MindMapNode[] = [];
  if (Array.isArray(rec.children)) {
    for (const child of rec.children) {
      const parsed = parseMindNode(child, depth + 1);
      if (parsed) children.push(parsed);
    }
  }
  return { label, children };
}

export function parseMindMap(text: string): MindMapData | null {
  const data = parseJsonObject(text);
  if (!data) return null;
  const rootRaw =
    data.root && typeof data.root === 'object' ? data.root : data;
  const root = parseMindNode(rootRaw);
  if (!root) return null;
  return { title: asString(data.title) || root.label, root };
}

export function parseAudioScript(text: string): AudioScriptData | null {
  const data = parseJsonObject(text);
  const linesRaw = data?.lines || data?.script;
  if (!Array.isArray(linesRaw) || linesRaw.length < 2) return null;
  let hosts: AudioHost[] = [];
  if (Array.isArray(data?.hosts)) {
    hosts = data.hosts.slice(0, 2).flatMap((raw, index) => {
      if (!raw || typeof raw !== 'object') return [];
      const rec = raw as Record<string, unknown>;
      const id = asString(rec.id) || (index === 0 ? 'A' : 'B');
      const name = asString(rec.name) || (id === 'A' ? 'Host A' : 'Host B');
      return [{ id, name }];
    });
  }
  if (hosts.length < 2) {
    hosts = [
      { id: 'A', name: 'Host A' },
      { id: 'B', name: 'Host B' },
    ];
  }
  const validIds = new Set(hosts.map((host) => host.id));
  const lines: AudioLine[] = [];
  for (const raw of linesRaw) {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    let host = asString(rec.host || rec.speaker || rec.id);
    if (!validIds.has(host)) host = hosts[lines.length % 2].id;
    const line = asString(rec.text || rec.line);
    if (!line) return null;
    lines.push({ host, text: line });
  }
  if (lines.length < 2) return null;
  return {
    title: asString(data?.title) || 'Audio overview',
    hosts,
    lines,
  };
}

export function parseSlides(text: string): SlidesData | null {
  const data = parseJsonObject(text);
  const slidesRaw = data?.slides || data?.outline;
  if (!Array.isArray(slidesRaw) || slidesRaw.length < 1) return null;
  const slides: Slide[] = [];
  for (const raw of slidesRaw) {
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as Record<string, unknown>;
    const title = asString(rec.title || rec.heading);
    const bulletsRaw = rec.bullets || rec.points || rec.items;
    const bullets = Array.isArray(bulletsRaw)
      ? bulletsRaw.map((item) => asString(item)).filter(Boolean)
      : [];
    const body = asString(rec.body);
    if (!title && bullets.length === 0 && !body) return null;
    slides.push({
      title: title || `Slide ${slides.length + 1}`,
      bullets,
      notes: asString(rec.notes),
      body,
    });
  }
  return {
    title: asString(data?.title) || slides[0].title,
    slides,
  };
}

export function studioDownloadFilename(item: {
  id: string;
  type: string;
  title?: string | null;
  content_type?: string | null;
}): string {
  const base = (item.title || item.id).replace(/[\\/:*?"<>|]+/g, '_').trim() || item.id;
  const contentType = item.content_type || '';
  if (contentType.startsWith('image/') || (item.type === 'infographic' && !contentType.includes('text/html'))) {
    return `${base}.png`;
  }
  if (item.type === 'html_poster' || contentType.includes('text/html')) {
    return `${base}.html`;
  }
  if (item.type === 'report') return `${base}.md`;
  return `${base}.json`;
}
