import type { MouseEvent } from 'react';

export default function CitationPill({
  n,
  onOpen,
}: {
  n?: string | number;
  onOpen?: (n: number) => void;
}) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return null;
  return (
    <button
      type="button"
      className="citation-pill"
      aria-label={`Open source ${num}`}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        onOpen?.(num);
      }}
    >
      {num}
    </button>
  );
}
