import { useEffect, useMemo, useState } from "react";
import {
  addPlusAddress,
  removePlusAddress,
  type NotesMap,
  type PlusAddress,
} from "../core/storage";
import { buildPlusAddress, normalizeSuffix, tagOf } from "../core/plus";
import { randomSuffix } from "../core/random";
import { splitAddress } from "../core/validation";
import { copyText } from "../core/clipboard";
import type { AccountSnapshot, Session } from "../core/tuta/types";
import { NoteEditor } from "./components";
import { CopyIcon, DiceIcon, NoteIcon, PlusIcon, TrashIcon } from "./icons";

interface Props {
  session: Session;
  snapshot: AccountSnapshot | null;
  notes: NotesMap;
  plus: PlusAddress[];
  base: string;
  onBaseChange: (value: string) => void;
  onPlusChange: (entries: PlusAddress[]) => void;
  onSaveNote: (address: string, text: string) => Promise<void>;
  showToast: (message: string) => void;
}

export function PlusPanel({
  session,
  snapshot,
  notes,
  plus,
  base,
  onBaseChange,
  onPlusChange,
  onSaveNote,
  showToast,
}: Props) {
  const [suffix, setSuffix] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [noteEditing, setNoteEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const bases = useMemo(() => {
    const out: string[] = [];
    const add = (value: string) => {
      if (value && !out.includes(value)) out.push(value);
    };
    if (snapshot?.primary) add(snapshot.primary);
    for (const alias of snapshot?.aliases ?? []) {
      if (alias.enabled) add(alias.mailAddress);
    }
    return out;
  }, [snapshot]);

  useEffect(() => {
    if (!base && bases.length > 0) onBaseChange(bases[0]!);
  }, [base, bases, onBaseChange]);

  const preview = useMemo(() => {
    if (!base) return "";
    if (!suffix.trim()) {
      const { local, domain } = splitAddress(base);
      return `${local}+<tag>@${domain}`;
    }
    try {
      return buildPlusAddress(base, suffix);
    } catch {
      return "";
    }
  }, [base, suffix]);

  async function handleCreate() {
    setError(null);
    setBusy(true);
    try {
      const chosen = suffix.trim() || randomSuffix(6);
      const address = buildPlusAddress(base, chosen);
      if (plus.some((entry) => entry.address.toLowerCase() === address.toLowerCase())) {
        throw new Error("That + address is already saved.");
      }
      const next = await addPlusAddress({ address, base, createdAt: Date.now() });
      onPlusChange(next);
      if (note.trim()) await onSaveNote(address, note);
      const copied = await copyText(address);
      showToast(copied ? `Saved ${address} (copied)` : `Saved ${address}`);
      setSuffix("");
      setNote("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the address.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(address: string) {
    const next = await removePlusAddress(address);
    onPlusChange(next);
    if (notes[address.toLowerCase()]?.note) await onSaveNote(address, "");
    setConfirmDelete(null);
    showToast(`Removed ${address}`);
  }

  return (
    <div className="plus-panel">
      <div className="panel create-panel">
        <div className="panel-title">
          <span>New + address</span>
          <span className="badge muted">local only</span>
        </div>
        <p className="hint">
          Routes automatically to the base alias. Nothing is created on Tuta's servers.
        </p>

        <label className="field">
          <span>Base alias</span>
          <select value={base} onChange={(event) => onBaseChange(event.target.value)}>
            {bases.length === 0 ? <option value="">No enabled aliases</option> : null}
            {bases.map((address) => (
              <option key={address} value={address}>
                {address}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Tag</span>
          <div className="input-row">
            <input
              value={suffix}
              onChange={(event) => setSuffix(event.target.value)}
              placeholder="newsletter (blank = random)"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              maxLength={32}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void handleCreate();
                }
              }}
            />
            <button
              type="button"
              className="btn ghost icon-only"
              title="Random tag"
              onClick={() => setSuffix(randomSuffix(6))}
            >
              <DiceIcon />
            </button>
          </div>
          {suffix && normalizeSuffix(suffix) !== suffix.trim().toLowerCase() ? (
            <span className="field-note">Unsupported characters are replaced or removed.</span>
          ) : null}
        </label>

        <label className="field">
          <span>Note (optional)</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Which service is this for?"
            maxLength={500}
          />
        </label>

        <div className="preview">
          <span className="preview-label">Address</span>
          <code>{preview || "Choose a base alias"}</code>
        </div>

        {error ? <div className="banner error">{error}</div> : null}

        <button
          type="button"
          className="btn primary block"
          disabled={busy || !base}
          onClick={() => void handleCreate()}
        >
          <PlusIcon /> {busy ? "Saving…" : "Save & copy"}
        </button>
      </div>

      <div className="panel-title list-title">
        <span>Saved + addresses</span>
        <span className="count">{plus.length}</span>
      </div>

      {plus.length === 0 ? (
        <p className="empty">No + addresses yet.</p>
      ) : (
        <ul className="alias-list plus-list">
          {plus.map((entry) => {
            const noteText = notes[entry.address.toLowerCase()]?.note ?? "";
            const baseAlias = snapshot?.aliases.find(
              (alias) => alias.mailAddress.toLowerCase() === entry.base.toLowerCase(),
            );
            const baseDisabled = baseAlias ? !baseAlias.enabled : false;
            return (
              <li key={entry.address} className="alias-row">
                <div className="row-main">
                  <button
                    type="button"
                    className="address"
                    title="Copy address"
                    onClick={() => {
                      void copyText(entry.address).then((ok) =>
                        showToast(ok ? `Copied ${entry.address}` : "Copy failed"),
                      );
                    }}
                  >
                    {entry.address}
                  </button>
                  <div className="row-meta">
                    <span className="badge muted">+{tagOf(entry.address)}</span>
                    <span className="note-text">via {entry.base}</span>
                    {baseDisabled ? <span className="badge warn">base disabled</span> : null}
                    {noteText ? <span className="note-text">{noteText}</span> : null}
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    title="Copy"
                    onClick={() => {
                      void copyText(entry.address).then((ok) =>
                        showToast(ok ? `Copied ${entry.address}` : "Copy failed"),
                      );
                    }}
                  >
                    <CopyIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={noteText ? "Edit note" : "Add note"}
                    onClick={() =>
                      setNoteEditing(noteEditing === entry.address ? null : entry.address)
                    }
                  >
                    <NoteIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Remove"
                    onClick={() => setConfirmDelete(entry.address)}
                  >
                    <TrashIcon />
                  </button>
                </div>
                {confirmDelete === entry.address ? (
                  <div className="confirm">
                    <span>Remove this + address?</span>
                    <button
                      type="button"
                      className="btn danger-ghost small"
                      onClick={() => void handleDelete(entry.address)}
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() => setConfirmDelete(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}
                {noteEditing === entry.address ? (
                  <NoteEditor
                    value={noteText}
                    onSave={(text) => onSaveNote(entry.address, text)}
                    onClose={() => setNoteEditing(null)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <p className="fine-print">
        + addresses are stored only in this browser. Signed in as {session.mailAddress}.
      </p>
    </div>
  );
}
