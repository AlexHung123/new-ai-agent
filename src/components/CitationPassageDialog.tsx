import { useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/utils/auth';
import { questionLocaleFromLanguage } from '@/lib/chat/pinQuestions';
import {
  knowledgeDocumentUrl,
  type CitationRef,
} from '@/lib/chat/citations';

export default function CitationPassageDialog({
  citation,
  onClose,
}: {
  citation: CitationRef;
  onClose: () => void;
}) {
  const [passage, setPassage] = useState(citation.pageContent || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(knowledgeDocumentUrl(citation)));

  useEffect(() => {
    const url = knowledgeDocumentUrl(citation);
    if (!url) {
      setLoading(false);
      if (!citation.pageContent) {
        setError('This citation has no linked document passage.');
      }
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(url, { headers: getAuthHeaders() });
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok) {
          const message =
            body && typeof body.message === 'string' && body.message
              ? body.message
              : 'Could not load this passage.';
          if (!citation.pageContent) setError(message);
          return;
        }
        const text = body?.document?.text;
        if (typeof text === 'string' && text.trim()) setPassage(text);
        else if (!citation.pageContent) setError('This document has no passage text.');
      } catch {
        if (!cancelled && !citation.pageContent) {
          setError('Could not load this passage.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [citation]);

  const subtitle = [citation.library, citation.path].filter(Boolean).join(':');
  const zh =
    questionLocaleFromLanguage(
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    ) === 'zh-Hant';

  return (
    <div className="citation-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="citation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="citation-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="citation-dialog-header">
          <div>
            <h2 id="citation-dialog-title">{citation.title}</h2>
            {subtitle ? <p className="citation-dialog-path">{subtitle}</p> : null}
          </div>
          <button type="button" className="citation-dialog-close" onClick={onClose}>
            {zh ? '關閉' : 'Close'}
          </button>
        </div>
        {loading ? <p className="citation-dialog-status">{zh ? '正在載入段落…' : 'Loading passage…'}</p> : null}
        {error && !passage ? <p className="citation-dialog-status">{error}</p> : null}
        {passage ? <pre className="citation-dialog-passage">{passage}</pre> : null}
      </div>
    </div>
  );
}
