import { useEffect, useRef, useState, type FormEvent } from "react";
import { TRACK_COLORS, TRACK_TEMPLATES, TrackCreate, type Track } from "@pgt/contracts";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { TextField } from "./TextField";
import { createTrack, listTracks } from "../lib/api";

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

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
      <GlassCard className="span-2 stack-lg">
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
              <li key={track.id} className="track-row">
                <span aria-hidden="true" className="track-dot" style={{ background: `var(--swatch-${track.color})` }} />
                <span className="t-body track-name">{track.name}</span>
                <span className="t-subhead c-2">{capitalised(track.template)}</span>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard className="span-2">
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
          <fieldset className="swatches">
            <legend className="sr-only">Color</legend>
            {TRACK_COLORS.map((value) => (
              <label key={value} className="swatch">
                <input
                  type="radio"
                  name="color"
                  className="sr-only"
                  checked={color === value}
                  onChange={() => setColor(value)}
                />
                <span aria-hidden="true" className="swatch-dot" style={{ background: `var(--swatch-${value})` }} />
                <span className="swatch-name t-footnote">{capitalised(value)}</span>
              </label>
            ))}
          </fieldset>
          {saveFailed && (
            <p role="alert" className="field-error t-subhead">
              Couldn't save the track. Try again.
            </p>
          )}
          <Button type="submit" disabled={saving} className="btn-block">
            Add track
          </Button>
        </form>
      </GlassCard>
    </>
  );
};
