import { useEffect, useRef, useState, type FormEvent } from "react";
import { TRACK_COLORS, TRACK_TEMPLATES, TrackCreate, TrackUpdate, type Track } from "@pgt/contracts";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { MetricsPanel } from "./MetricsPanel";
import { TextField } from "./TextField";
import { createTrack, deleteTrack, listTracks, updateTrack } from "../lib/api";

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type ColorPickerProps = { name: string; value: Track["color"]; onChange: (color: Track["color"]) => void };

const ColorPicker = ({ name, value, onChange }: ColorPickerProps) => (
  <fieldset className="swatches">
    <legend className="sr-only">Color</legend>
    {TRACK_COLORS.map((option) => (
      <label key={option} className="swatch">
        <input type="radio" name={name} className="sr-only" checked={value === option} onChange={() => onChange(option)} />
        <span aria-hidden="true" className="swatch-dot" style={{ background: `var(--swatch-${option})` }} />
        <span className="swatch-name t-footnote">{capitalised(option)}</span>
      </label>
    ))}
  </fieldset>
);

type TrackRowProps = { track: Track; onUpdated: (track: Track) => void; onDeleted: (id: string) => void };

const TrackRow = ({ track, onUpdated, onDeleted }: TrackRowProps) => {
  const [panel, setPanel] = useState<"edit" | "delete" | "metrics" | null>(null);
  const [name, setName] = useState(track.name);
  const [color, setColor] = useState(track.color);
  const [nameError, setNameError] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = (next: "edit" | "delete" | "metrics") => {
    setName(track.name);
    setColor(track.color);
    setNameError("");
    setFailed(false);
    setPanel(next);
  };

  const run = async (action: () => Promise<void>) => {
    setFailed(false);
    setBusy(true);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const parsed = TrackUpdate.safeParse({ name, color });
    if (!parsed.success) {
      setNameError("Give the track a name of up to 80 characters.");
      return;
    }
    setNameError("");
    void run(async () => {
      onUpdated(await updateTrack(track.id, parsed.data));
      setPanel(null);
    });
  };

  return (
    <li className="track-row">
      <span aria-hidden="true" className="track-dot" style={{ background: `var(--swatch-${track.color})` }} />
      <span className="t-body track-name">{track.name}</span>
      <span className="t-subhead c-2">{capitalised(track.template)}</span>
      <span className="track-row-actions">
        <Button className="btn-sm" aria-expanded={panel === "metrics"} onClick={() => (panel === "metrics" ? setPanel(null) : open("metrics"))}>
          Metrics
        </Button>
        <Button className="btn-sm" aria-label={`Edit ${track.name}`} onClick={() => open("edit")}>
          Edit
        </Button>
        <Button className="btn-sm" aria-label={`Delete ${track.name}`} onClick={() => open("delete")}>
          Delete
        </Button>
      </span>
      {panel === "edit" && (
        <form aria-label="Edit track" onSubmit={save} noValidate className="track-panel stack-lg">
          <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} error={nameError} autoComplete="off" />
          <ColorPicker name={`color-${track.id}`} value={color} onChange={setColor} />
          <div className="track-actions">
            <Button type="submit" className="btn-sm" disabled={busy}>
              Save
            </Button>
            <Button className="btn-sm" onClick={() => setPanel(null)}>Cancel</Button>
          </div>
        </form>
      )}
      {panel === "delete" && (
        <div className="track-panel stack-lg">
          <p className="t-subhead">This removes the track from your list.</p>
          <div className="track-actions">
            <Button className="btn-sm" disabled={busy} onClick={() => run(async () => { await deleteTrack(track.id); onDeleted(track.id); })}>
              Delete track
            </Button>
            <Button className="btn-sm" onClick={() => setPanel(null)}>Cancel</Button>
          </div>
        </div>
      )}
      {panel === "metrics" && <MetricsPanel trackId={track.id} trackName={track.name} />}
      {failed && (
        <p role="alert" className="field-error t-subhead track-panel">
          Couldn't save that change. Try again.
        </p>
      )}
    </li>
  );
};

export const TracksPage = () => {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<Track["template"]>("course");
  const [color, setColor] = useState<Track["color"]>("spruce");
  const [nameError, setNameError] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listTracks().then(setTracks, () => setLoadFailed(true));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = TrackCreate.safeParse({ name, template, color });
    if (!parsed.success) {
      setNameError("Give the track a name of up to 80 characters.");
      nameRef.current?.focus();
      return;
    }
    setNameError("");
    setSaveFailed(false);
    setSaving(true);
    try {
      const created = await createTrack(parsed.data);
      setTracks((current) => [...(current ?? []), created]);
      setName("");
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <GlassCard className="stack-lg settings-group">
        <h2 className="t-headline">Tracks</h2>
        {loadFailed && (
          <p role="alert" className="field-error t-subhead">
            Couldn't load your tracks. Try again in a moment.
          </p>
        )}
        {tracks?.length === 0 && (
          <p role="status" className="t-subhead c-2">
            No tracks yet. Add your first one below.
          </p>
        )}
        {tracks && tracks.length > 0 && (
          <ul aria-label="Tracks" className="rows">
            {tracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                onUpdated={(updated) => setTracks((current) => current?.map((t) => (t.id === updated.id ? updated : t)) ?? null)}
                onDeleted={(id) => setTracks((current) => current?.filter((t) => t.id !== id) ?? null)}
              />
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard>
        <form aria-label="New track" onSubmit={submit} noValidate className="stack-lg">
          <h2 className="t-headline">New track</h2>
          <TextField
            ref={nameRef}
            label="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={nameError}
            autoComplete="off"
          />
          <div className="field">
            <label htmlFor="track-template" className="field-label t-footnote">
              Template
            </label>
            <select
              id="track-template"
              value={template}
              onChange={(event) => setTemplate(event.target.value as Track["template"])}
              className="field-control"
            >
              {TRACK_TEMPLATES.map((value) => (
                <option key={value} value={value}>
                  {capitalised(value)}
                </option>
              ))}
            </select>
          </div>
          <ColorPicker name="color" value={color} onChange={setColor} />
          {saveFailed && (
            <p role="alert" className="field-error t-subhead">
              Couldn't save the track. Try again.
            </p>
          )}
          <Button type="submit" disabled={saving} className="btn-sm">
            Add track
          </Button>
        </form>
      </GlassCard>
    </>
  );
};
