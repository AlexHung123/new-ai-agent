'use client';

import { useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';

export function StudioHtmlEmbed({
  itemId,
  onBack,
}: {
  itemId: string;
  onBack?: () => void;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setHtml(null);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(itemId)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
        const text = await res.text();
        if (!cancelled) setHtml(text);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not load artifact',
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  const download = () => {
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${itemId}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="studio-html-embed">
      <div className="studio-html-embed-bar">
        {onBack ? (
          <button type="button" className="studio-html-embed-back" onClick={onBack}>
            Back
          </button>
        ) : null}
        <span className="studio-html-embed-label">HTML poster</span>
        <button
          type="button"
          className="studio-html-embed-download"
          onClick={download}
          disabled={!html}
        >
          Download
        </button>
      </div>
      {error ? (
        <p className="studio-html-embed-error">{error}</p>
      ) : html ? (
        <iframe
          className="studio-html-embed-frame"
          title="Studio HTML poster"
          sandbox="allow-scripts"
          srcDoc={html}
        />
      ) : (
        <p className="studio-html-embed-loading">Loading artifact…</p>
      )}
    </div>
  );
}
