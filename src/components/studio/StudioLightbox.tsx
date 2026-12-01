'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from 'react';
import { X } from 'lucide-react';
import { getAuthHeaders } from '@/lib/utils/auth';
import { appApiUrl } from '@/lib/studio/appPath';
import {
  lightboxImageLayout,
  stepLightboxZoom,
} from '@/lib/studio/lightboxZoom';
import type { StudioItem } from '@/lib/studio/types';
import { isStudioImageItem } from './StudioItemPreview';
import { StudioArtifactView } from './StudioArtifactView';

function StudioLightboxImage({
  url,
  alt,
  zoom,
}: {
  url: string;
  alt: string;
  zoom: number;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const prevZoomRef = useRef(zoom);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });

  useEffect(() => {
    setNatural({ width: 0, height: 0 });
  }, [url]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const update = () => {
      setFrame({ width: stage.clientWidth, height: stage.clientHeight });
    };
    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const readNaturalSize = (image: HTMLImageElement) => {
    if (!image.naturalWidth || !image.naturalHeight) return;
    setNatural((prev) =>
      prev.width === image.naturalWidth && prev.height === image.naturalHeight
        ? prev
        : { width: image.naturalWidth, height: image.naturalHeight },
    );
  };

  const onImageLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    readNaturalSize(event.currentTarget);
  };

  useLayoutEffect(() => {
    const image = imageRef.current;
    if (image?.complete) readNaturalSize(image);
  }, [url]);

  const layout = lightboxImageLayout(
    natural.width,
    natural.height,
    frame.width,
    frame.height,
    zoom,
  );
  const ready = layout.width > 0 && layout.height > 0;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const prev = prevZoomRef.current;
    prevZoomRef.current = zoom;
    if (!canvas) return;
    if (!layout.canPan) {
      canvas.scrollLeft = 0;
      canvas.scrollTop = 0;
      return;
    }
    if (prev <= 0 || prev === zoom) return;
    const ratio = zoom / prev;
    canvas.scrollLeft =
      canvas.scrollLeft * ratio + (canvas.clientWidth * (ratio - 1)) / 2;
    canvas.scrollTop =
      canvas.scrollTop * ratio + (canvas.clientHeight * (ratio - 1)) / 2;
  }, [layout.canPan, layout.height, layout.width, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout.canPan) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      startLeft = canvas.scrollLeft;
      startTop = canvas.scrollTop;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add('is-panning');
      event.preventDefault();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      canvas.scrollLeft = startLeft - (event.clientX - startX);
      canvas.scrollTop = startTop - (event.clientY - startY);
    };
    const endDrag = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.classList.remove('is-panning');
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endDrag);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.classList.remove('is-panning');
    };
  }, [layout.canPan]);

  return (
    <div className="studio-lightbox-stage" ref={stageRef}>
      <div
        className="studio-lightbox-canvas"
        ref={canvasRef}
        data-can-pan={layout.canPan ? 'true' : 'false'}
      >
        <div
          className="studio-lightbox-sizer"
          style={
            ready
              ? {
                  width: Math.max(frame.width, layout.width),
                  height: Math.max(frame.height, layout.height),
                }
              : undefined
          }
        >
          <img
            ref={imageRef}
            src={url}
            alt={alt}
            draggable={false}
            onLoad={onImageLoad}
            style={
              ready
                ? { width: layout.width, height: layout.height }
                : {
                    position: 'absolute',
                    width: 0,
                    height: 0,
                    overflow: 'hidden',
                  }
            }
          />
        </div>
      </div>
    </div>
  );
}

export function StudioLightbox({
  item,
  onClose,
}: {
  item: StudioItem;
  onClose: () => void;
}) {
  const isImage = isStudioImageItem(item);
  const isHtml =
    item.type === 'html_poster' ||
    (!isImage && (item.content_type || '').includes('text/html'));
  const isInteractive = !isImage && !isHtml;
  const [zoom, setZoom] = useState(1);
  const [url, setUrl] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setZoom(1);
    setUrl(null);
    setHtml(null);
    setError(null);
    if (isInteractive) {
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      try {
        const res = await fetch(
          appApiUrl(`/api/studio/items/${encodeURIComponent(item.id)}/content`),
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`Could not load artifact (${res.status})`);
        if (isImage) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) setUrl(objectUrl);
          else URL.revokeObjectURL(objectUrl);
          return;
        }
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
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, isImage, isInteractive]);

  return (
    <div
      className="studio-lightbox-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="studio-lightbox"
        role="dialog"
        aria-modal="true"
        aria-label={item.title || 'Studio artifact'}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="studio-lightbox-bar">
          <h2>{item.title || 'Untitled'}</h2>
          {isImage ? (
            <div className="studio-lightbox-zoom">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((value) => stepLightboxZoom(value, -1))}
              >
                −
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((value) => stepLightboxZoom(value, 1))}
              >
                +
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className="studio-dialog-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
        {error ? (
          <p className="studio-lightbox-error">{error}</p>
        ) : isInteractive ? (
          <div className="studio-lightbox-artifact">
            <StudioArtifactView item={item} />
          </div>
        ) : isImage && url ? (
          <StudioLightboxImage
            url={url}
            alt={item.title || 'Infographic'}
            zoom={zoom}
          />
        ) : html ? (
          <iframe
            className="studio-lightbox-frame"
            title={item.title || 'HTML poster'}
            sandbox="allow-scripts"
            srcDoc={html}
          />
        ) : (
          <p className="studio-lightbox-error">Loading artifact…</p>
        )}
      </div>
    </div>
  );
}
