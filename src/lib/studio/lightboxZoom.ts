export const LIGHTBOX_ZOOM_MIN = 0.5;
export const LIGHTBOX_ZOOM_MAX = 3;
export const LIGHTBOX_ZOOM_STEP = 0.25;

export type LightboxImageLayout = {
  width: number;
  height: number;
  fitScale: number;
  canPan: boolean;
};

export function containScale(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
): number {
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    frameWidth <= 0 ||
    frameHeight <= 0
  ) {
    return 0;
  }
  return Math.min(frameWidth / naturalWidth, frameHeight / naturalHeight);
}

export function stepLightboxZoom(zoom: number, direction: -1 | 1): number {
  const next = Math.round((zoom + direction * LIGHTBOX_ZOOM_STEP) * 100) / 100;
  return Math.min(LIGHTBOX_ZOOM_MAX, Math.max(LIGHTBOX_ZOOM_MIN, next));
}

export function lightboxImageLayout(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
): LightboxImageLayout {
  const fitScale = containScale(
    naturalWidth,
    naturalHeight,
    frameWidth,
    frameHeight,
  );
  if (fitScale <= 0 || zoom <= 0) {
    return { width: 0, height: 0, fitScale, canPan: false };
  }

  // Floor so subpixel rounding cannot make a 100% view overflow the frame.
  let width = Math.max(1, Math.floor(naturalWidth * fitScale * zoom));
  let height = Math.max(1, Math.floor(naturalHeight * fitScale * zoom));
  if (zoom <= 1) {
    if (width > frameWidth) width = Math.floor(frameWidth);
    if (height > frameHeight) height = Math.floor(frameHeight);
    // Re-sync the shorter side so a clamp cannot stretch the image.
    const widthBound = width / naturalWidth;
    const heightBound = height / naturalHeight;
    const scale = Math.min(widthBound, heightBound);
    width = Math.max(1, Math.floor(naturalWidth * scale));
    height = Math.max(1, Math.floor(naturalHeight * scale));
  }

  return {
    width,
    height,
    fitScale,
    canPan: zoom > 1,
  };
}
