'use client';

import { useEffect, useMemo, useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import type { StudioItem } from '@/lib/studio/types';
import {
  parseAudioScript,
  parseFlashcards,
  parseMindMap,
  parseQuiz,
  parseSlides,
  type AudioScriptData,
  type FlashcardsData,
  type MindMapData,
  type MindMapNode,
  type QuizData,
  type SlidesData,
} from '@/lib/studio/artifacts';

async function fetchItemText(itemId: string): Promise<string> {
  const res = await fetch(
    appApiUrl(`/api/studio/items/${encodeURIComponent(itemId)}/content`),
    { headers: getAuthHeaders() },
  );
  if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
  return res.text();
}

async function downloadQuery(itemId: string, query: string, filename: string) {
  const res = await fetch(
    appApiUrl(`/api/studio/items/${encodeURIComponent(itemId)}/content?${query}`),
    { headers: getAuthHeaders() },
  );
  if (!res.ok) throw new Error('Could not download artifact');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function StudioArtifactView({
  item,
  compact = false,
}: {
  item: StudioItem;
  compact?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setText(null);
    setError(null);
    void (async () => {
      try {
        const next = await fetchItemText(item.id);
        if (!cancelled) setText(next);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load artifact');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  if (error) return <p className="studio-artifact-error">{error}</p>;
  if (text === null) return <p className="studio-artifact-loading">Loading artifact…</p>;

  if (item.type === 'report') {
    return <StudioReportView markdown={text} compact={compact} />;
  }
  if (item.type === 'quiz') {
    const data = parseQuiz(text);
    if (!data) return <p className="studio-artifact-error">Quiz data was invalid.</p>;
    return <StudioQuizView data={data} />;
  }
  if (item.type === 'flashcards') {
    const data = parseFlashcards(text);
    if (!data) return <p className="studio-artifact-error">Flashcard data was invalid.</p>;
    return <StudioFlashcardsView data={data} />;
  }
  if (item.type === 'mind_map') {
    const data = parseMindMap(text);
    if (!data) return <p className="studio-artifact-error">Mind map data was invalid.</p>;
    return <StudioMindMapView data={data} />;
  }
  if (item.type === 'audio_overview') {
    const data = parseAudioScript(text);
    if (!data) return <p className="studio-artifact-error">Audio script was invalid.</p>;
    return <StudioAudioView itemId={item.id} data={data} title={item.title} />;
  }
  if (item.type === 'slides') {
    const data = parseSlides(text);
    if (!data) return <p className="studio-artifact-error">Slide outline was invalid.</p>;
    return <StudioSlidesView itemId={item.id} data={data} title={item.title} />;
  }
  return <pre className="studio-artifact-raw">{text}</pre>;
}

function StudioReportView({
  markdown,
  compact,
}: {
  markdown: string;
  compact?: boolean;
}) {
  return (
    <div className={`studio-report${compact ? ' is-compact' : ''}`}>
      <Markdown>{markdown}</Markdown>
    </div>
  );
}

function StudioQuizView({ data }: { data: QuizData }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const question = data.questions[index];

  const pick = (choice: number) => {
    if (picked !== null) return;
    setPicked(choice);
    if (choice === question.answer) setScore((value) => value + 1);
  };

  const next = () => {
    if (index + 1 >= data.questions.length) {
      setDone(true);
      return;
    }
    setIndex((value) => value + 1);
    setPicked(null);
  };

  const restart = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  if (done) {
    return (
      <div className="studio-quiz">
        <h3 className="studio-artifact-heading">{data.title}</h3>
        <p className="studio-quiz-score">
          Score: {score} / {data.questions.length}
        </p>
        <button type="button" className="studio-artifact-button" onClick={restart}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="studio-quiz">
      <div className="studio-artifact-toolbar">
        <h3 className="studio-artifact-heading">{data.title}</h3>
        <span>
          {index + 1} / {data.questions.length}
        </span>
      </div>
      <p className="studio-quiz-prompt">{question.question}</p>
      <ul className="studio-quiz-choices">
        {question.choices.map((choice, choiceIndex) => {
          const revealed = picked !== null;
          const isAnswer = choiceIndex === question.answer;
          const isPicked = picked === choiceIndex;
          return (
            <li key={`${choice}-${choiceIndex}`}>
              <button
                type="button"
                className={`studio-quiz-choice${
                  revealed && isAnswer ? ' is-correct' : ''
                }${revealed && isPicked && !isAnswer ? ' is-wrong' : ''}`}
                disabled={revealed}
                onClick={() => pick(choiceIndex)}
              >
                {choice}
              </button>
            </li>
          );
        })}
      </ul>
      {picked !== null ? (
        <div className="studio-quiz-reveal">
          {question.explanation ? <p>{question.explanation}</p> : null}
          <button type="button" className="studio-artifact-button" onClick={next}>
            {index + 1 >= data.questions.length ? 'See score' : 'Next question'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function StudioFlashcardsView({ data }: { data: FlashcardsData }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = data.cards[index];

  const go = (nextIndex: number) => {
    setIndex(nextIndex);
    setFlipped(false);
  };

  return (
    <div className="studio-flashcards">
      <div className="studio-artifact-toolbar">
        <h3 className="studio-artifact-heading">{data.title}</h3>
        <span>
          {index + 1} / {data.cards.length}
        </span>
      </div>
      <button
        type="button"
        className={`studio-flashcard${flipped ? ' is-flipped' : ''}`}
        onClick={() => setFlipped((value) => !value)}
        aria-pressed={flipped}
        aria-label={flipped ? 'Show front' : 'Flip card'}
      >
        <span className="studio-flashcard-inner">
          <span className="studio-flashcard-face studio-flashcard-front">
            {card.front}
          </span>
          <span className="studio-flashcard-face studio-flashcard-back">
            {card.back}
          </span>
        </span>
      </button>
      <div className="studio-artifact-toolbar">
        <button
          type="button"
          className="studio-artifact-button"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="studio-artifact-button"
          onClick={() => setFlipped((value) => !value)}
        >
          Flip
        </button>
        <button
          type="button"
          className="studio-artifact-button"
          disabled={index + 1 >= data.cards.length}
          onClick={() => go(index + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

function MindMapTree({ node, depth }: { node: MindMapNode; depth: number }) {
  const [open, setOpen] = useState(depth < 2);
  const hasChildren = node.children.length > 0;
  return (
    <li className="studio-mindmap-node">
      {hasChildren ? (
        <button
          type="button"
          className="studio-mindmap-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? '−' : '+'}
        </button>
      ) : (
        <span className="studio-mindmap-leaf" aria-hidden="true">
          ·
        </span>
      )}
      <span className="studio-mindmap-label">{node.label}</span>
      {hasChildren && open ? (
        <ul>
          {node.children.map((child, index) => (
            <MindMapTree
              key={`${child.label}-${index}`}
              node={child}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function StudioMindMapView({ data }: { data: MindMapData }) {
  const [zoom, setZoom] = useState(1);
  return (
    <div className="studio-mindmap">
      <div className="studio-artifact-toolbar">
        <h3 className="studio-artifact-heading">{data.title}</h3>
        <div className="studio-lightbox-zoom">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() =>
              setZoom((value) => Math.max(0.5, Math.round((value - 0.25) * 100) / 100))
            }
          >
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              setZoom((value) => Math.min(3, Math.round((value + 0.25) * 100) / 100))
            }
          >
            +
          </button>
        </div>
      </div>
      <div className="studio-mindmap-canvas">
        <ul className="studio-mindmap-root" style={{ transform: `scale(${zoom})` }}>
          <MindMapTree node={data.root} depth={0} />
        </ul>
      </div>
    </div>
  );
}

function StudioAudioView({
  itemId,
  data,
  title,
}: {
  itemId: string;
  data: AudioScriptData;
  title?: string | null;
}) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const hostNames = useMemo(() => {
    const map = new Map(data.hosts.map((host) => [host.id, host.name]));
    return map;
  }, [data.hosts]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setAudioUrl(null);
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(
            `/api/studio/items/${encodeURIComponent(itemId)}/content?file=audio`,
          ),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) return;
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setAudioUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      } catch {
        // Script is still usable when companion audio is missing.
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemId]);

  return (
    <div className="studio-audio">
      <h3 className="studio-artifact-heading">{title || data.title}</h3>
      {audioUrl ? (
        <audio className="studio-audio-player" controls src={audioUrl} />
      ) : (
        <p className="studio-artifact-note">
          Spoken audio is not available for this item. The two-host script is
          below.
        </p>
      )}
      <ol className="studio-audio-script">
        {data.lines.map((line, index) => (
          <li key={`${line.host}-${index}`}>
            <strong>{hostNames.get(line.host) || line.host}</strong>
            <span>{line.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StudioSlideFrame({
  slide,
  index,
  total,
}: {
  slide: SlidesData['slides'][number];
  index: number;
  total: number;
}) {
  return (
    <div className="studio-slide-frame">
      <p className="studio-slide-index">
        {index + 1} / {total}
      </p>
      <h3>{slide.title}</h3>
      {slide.body ? <p>{slide.body}</p> : null}
      {slide.bullets.length > 0 ? (
        <ul>
          {slide.bullets.map((bullet, bulletIndex) => (
            <li key={`${bullet}-${bulletIndex}`}>{bullet}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function StudioSlidesView({
  itemId,
  data,
  title,
}: {
  itemId: string;
  data: SlidesData;
  title?: string | null;
}) {
  const [index, setIndex] = useState(0);
  const [slideshow, setSlideshow] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const slide = data.slides[index];
  const base = (title || data.title || itemId).replace(/[\\/:*?"<>|]+/g, '_');

  const go = (nextIndex: number) => {
    setIndex(Math.max(0, Math.min(data.slides.length - 1, nextIndex)));
  };

  useEffect(() => {
    if (!slideshow) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSlideshow(false);
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        go(index + 1);
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        go(index - 1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [slideshow, index, data.slides.length]);

  const exportSlides = async (format: 'pdf' | 'pptx') => {
    setExportError(null);
    try {
      await downloadQuery(
        itemId,
        `export=${format}&download=1`,
        `${base}.${format}`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Could not export slides');
    }
  };

  return (
    <div className="studio-slides">
      <div className="studio-artifact-toolbar">
        <h3 className="studio-artifact-heading">{title || data.title}</h3>
        <div className="studio-slides-actions">
          <button
            type="button"
            className="studio-artifact-button"
            onClick={() => setSlideshow(true)}
          >
            Start slideshow
          </button>
          <button
            type="button"
            className="studio-artifact-button"
            onClick={() => void exportSlides('pdf')}
          >
            Download PDF
          </button>
          <button
            type="button"
            className="studio-artifact-button"
            onClick={() => void exportSlides('pptx')}
          >
            Download PPTX
          </button>
        </div>
      </div>
      {exportError ? <p className="studio-artifact-error">{exportError}</p> : null}
      <StudioSlideFrame slide={slide} index={index} total={data.slides.length} />
      {slide.notes ? <p className="studio-slide-notes">{slide.notes}</p> : null}
      <div className="studio-artifact-toolbar">
        <button
          type="button"
          className="studio-artifact-button"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="studio-artifact-button"
          disabled={index + 1 >= data.slides.length}
          onClick={() => go(index + 1)}
        >
          Next
        </button>
      </div>
      {slideshow ? (
        <div
          className="studio-slideshow"
          role="dialog"
          aria-modal="true"
          aria-label="Slideshow"
          onClick={() => setSlideshow(false)}
        >
          <div
            className="studio-slideshow-stage"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="studio-artifact-toolbar">
              <span>{title || data.title}</span>
              <button
                type="button"
                className="studio-artifact-button"
                onClick={() => setSlideshow(false)}
              >
                Exit slideshow
              </button>
            </div>
            <StudioSlideFrame
              slide={slide}
              index={index}
              total={data.slides.length}
            />
            <div className="studio-artifact-toolbar">
              <button
                type="button"
                className="studio-artifact-button"
                disabled={index === 0}
                onClick={() => go(index - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="studio-artifact-button"
                disabled={index + 1 >= data.slides.length}
                onClick={() => go(index + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
