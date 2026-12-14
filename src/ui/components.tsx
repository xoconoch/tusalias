import { useState } from "react";

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="spinner-wrap" role="status" aria-live="polite">
      <span className="spinner" />
      {label ? <span>{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  );
}

export function NoteEditor({
  value,
  onSave,
  onClose,
}: {
  value: string;
  onSave: (text: string) => Promise<void> | void;
  onClose: () => void;
}) {
  const [text, setText] = useState(value);
  const [saving, setSaving] = useState(false);

  return (
    <div className="note-editor">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        maxLength={500}
        placeholder="Where did you use this address?"
        autoFocus
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
      />
      <div className="note-actions">
        <button
          type="button"
          className="btn primary small"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            void Promise.resolve(onSave(text)).finally(() => {
              setSaving(false);
              onClose();
            });
          }}
        >
          Save note
        </button>
        <button type="button" className="btn ghost small" onClick={onClose}>
          Cancel
        </button>
        {value ? (
          <button
            type="button"
            className="btn danger-ghost small"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void Promise.resolve(onSave("")).finally(() => {
                setSaving(false);
                onClose();
              });
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}
