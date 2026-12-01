import { useEffect, useRef, useState, type FormEvent } from "react";
import { TaskCreate, type Track } from "@pgt/contracts";
import { Button } from "./Button";
import { TextField } from "./TextField";
import { createTask, listTracks, notifyTasksChanged } from "../lib/api";

type Outcome = "idle" | "added" | "failed";

export const QuickAddForm = ({ today }: { today: string }) => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState("30");
  const [trackId, setTrackId] = useState("");
  const [date, setDate] = useState(today);
  const [invalid, setInvalid] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>("idle");
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listTracks().then(setTracks, () => undefined);
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = TaskCreate.safeParse({ trackId: trackId || tracks[0]?.id, plannedDate: date, title, minutes: Number(minutes) });
    setOutcome("idle");
    setInvalid(!parsed.success);
    if (!parsed.success) {
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await createTask(parsed.data);
      setTitle("");
      setOutcome("added");
      notifyTasksChanged();
    } catch {
      setOutcome("failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form aria-label="Quick add task" onSubmit={submit} noValidate className="stack-lg">
      <TextField
        ref={titleRef}
        label="Title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={invalid ? "Add a title up to 120 characters and 1 to 600 minutes." : ""}
        autoComplete="off"
      />
      <TextField label="Minutes" type="number" inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      <div className="field">
        <label htmlFor="bar-add-track" className="field-label t-footnote">
          Track
        </label>
        <select id="bar-add-track" value={trackId || tracks[0]?.id || ""} onChange={(event) => setTrackId(event.target.value)} className="field-control">
          {tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.name}
            </option>
          ))}
        </select>
      </div>
      <TextField label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      <Button type="submit" disabled={saving} className="btn-block">
        Add
      </Button>
      {outcome === "added" && (
        <p role="status" className="t-subhead c-2">
          Added
        </p>
      )}
      {outcome === "failed" && (
        <p role="alert" className="field-error t-subhead">
          Couldn't add that task. Try again.
        </p>
      )}
    </form>
  );
};
