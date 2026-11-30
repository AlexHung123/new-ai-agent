export function stripStudioItem<T>(value: T): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const rec = value as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(rec, 'dochub_file_id')) return value;
  const { dochub_file_id: _omit, ...rest } = rec;
  return rest as T;
}

export function stripStudioItemsPayload(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const rec = body as Record<string, unknown>;
  if (Array.isArray(rec.items)) {
    return { ...rec, items: rec.items.map((item) => stripStudioItem(item)) };
  }
  if (rec.item && typeof rec.item === 'object') {
    return { ...rec, item: stripStudioItem(rec.item) };
  }
  return stripStudioItem(body);
}
