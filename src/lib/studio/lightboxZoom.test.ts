import { describe, expect, it } from 'vitest';
import {
  LIGHTBOX_ZOOM_MAX,
  LIGHTBOX_ZOOM_MIN,
  containScale,
  lightboxImageLayout,
  stepLightboxZoom,
} from './lightboxZoom';

describe('lightbox contain zoom', () => {
  it('fits a square image into a shorter frame without cropping', () => {
    const layout = lightboxImageLayout(1024, 1024, 1152, 800, 1);
    expect(layout.fitScale).toBeCloseTo(800 / 1024);
    expect(layout.width).toBeLessThanOrEqual(1152);
    expect(layout.height).toBeLessThanOrEqual(800);
    expect(layout.width).toBe(layout.height);
    expect(layout.height).toBe(800);
    expect(layout.canPan).toBe(false);
  });

  it('fits a wide image into the frame width and letterboxes vertically', () => {
    const layout = lightboxImageLayout(2000, 800, 1000, 900, 1);
    expect(layout.width).toBe(1000);
    expect(layout.height).toBe(400);
    expect(layout.canPan).toBe(false);
  });

  it('treats 100% as contain even when the native image is smaller than the frame', () => {
    const layout = lightboxImageLayout(400, 300, 800, 600, 1);
    expect(layout.width).toBe(800);
    expect(layout.height).toBe(600);
    expect(layout.fitScale).toBe(2);
  });

  it('allows panning only after zooming past the contain size', () => {
    const fitted = lightboxImageLayout(1024, 1024, 800, 600, 1);
    const zoomed = lightboxImageLayout(1024, 1024, 800, 600, 1.25);
    expect(fitted.canPan).toBe(false);
    expect(zoomed.canPan).toBe(true);
    expect(zoomed.width).toBeGreaterThan(fitted.width);
    expect(zoomed.height).toBeGreaterThan(fitted.height);
    expect(zoomed.width).toBeGreaterThan(600);
    expect(zoomed.height).toBeGreaterThan(600);
  });

  it('keeps aspect ratio at 100% after flooring', () => {
    const layout = lightboxImageLayout(1920, 1080, 701, 401, 1);
    expect(layout.width).toBeLessThanOrEqual(701);
    expect(layout.height).toBeLessThanOrEqual(401);
    const ratio = layout.width / layout.height;
    expect(ratio).toBeCloseTo(1920 / 1080, 2);
  });

  it('returns an empty layout until the image and frame are measured', () => {
    expect(containScale(0, 100, 800, 600)).toBe(0);
    expect(lightboxImageLayout(1024, 1024, 0, 600, 1)).toEqual({
      width: 0,
      height: 0,
      fitScale: 0,
      canPan: false,
    });
  });

  it('steps zoom around the contain baseline and clamps the range', () => {
    expect(stepLightboxZoom(1, 1)).toBe(1.25);
    expect(stepLightboxZoom(1, -1)).toBe(0.75);
    expect(stepLightboxZoom(LIGHTBOX_ZOOM_MIN, -1)).toBe(LIGHTBOX_ZOOM_MIN);
    expect(stepLightboxZoom(LIGHTBOX_ZOOM_MAX, 1)).toBe(LIGHTBOX_ZOOM_MAX);
  });
});
