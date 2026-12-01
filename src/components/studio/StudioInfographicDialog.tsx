'use client';

import type { StudioPin } from '@/lib/studio/types';
import { StudioCustomiseDialog } from './StudioCustomiseDialog';

export function StudioInfographicDialog({
  open,
  pins,
  busy,
  error,
  onClose,
  onGenerate,
}: {
  open: boolean;
  pins: StudioPin[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (input: { instruction: string; pins: StudioPin[] }) => void;
}) {
  return (
    <StudioCustomiseDialog
      open={open}
      type="infographic"
      pins={pins}
      busy={busy}
      error={error}
      onClose={onClose}
      onGenerate={onGenerate}
    />
  );
}
