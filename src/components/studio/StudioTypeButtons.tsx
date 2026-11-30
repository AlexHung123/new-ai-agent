'use client';

export function StudioTypeButtons({
  disabled,
  creating,
  onCreate,
}: {
  disabled?: boolean;
  creating?: boolean;
  onCreate: (type: 'infographic') => void;
}) {
  return (
    <div className="studio-type-buttons">
      <button
        type="button"
        className="studio-type-button"
        disabled={disabled || creating}
        onClick={() => onCreate('infographic')}
      >
        Infographic
      </button>
    </div>
  );
}
