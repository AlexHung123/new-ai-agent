function createdAtMs(createdAt: string): number {
  const time = Date.parse(createdAt);
  return Number.isFinite(time) ? time : 0;
}

export function sortChatsByCreatedAtDesc<T extends { createdAt: string }>(
  chats: T[],
): T[] {
  return [...chats].sort(
    (a, b) => createdAtMs(b.createdAt) - createdAtMs(a.createdAt),
  );
}
