import type { StudioItem, StudioPin } from './types';

export function pinKey(pin: StudioPin): string {
  return `${pin.library}:${pin.path}`;
}

export function samePinSet(left: StudioPin[] = [], right: StudioPin[] = []): boolean {
  const a = new Set(left.map(pinKey));
  const b = new Set(right.map(pinKey));
  if (a.size !== b.size) return false;
  for (const key of a) {
    if (!b.has(key)) return false;
  }
  return true;
}

/** A succeeded artifact is stale when the chat's checked sources no longer match the pins it was built from. */
export function isStudioItemStale(
  item: StudioItem,
  currentPins: StudioPin[] = [],
): boolean {
  if (item.status !== 'succeeded') return false;
  return !samePinSet(item.pins || [], currentPins);
}
