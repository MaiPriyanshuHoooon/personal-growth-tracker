import { useEffect, useState, type FormEvent } from "react";
import { EXERCISE_KINDS, ExerciseCreate, TempoLogCreate, type GuitarExercise, type TempoDetail } from "@pgt/contracts";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { createExercise, deleteExercise, getTempo, listExercises, logTempo } from "../lib/api";

const GENERIC_FAILURE = "Something went wrong. Try again.";
const BPM_HINT = "Enter a whole number from 20 to 300.";

const KIND_LABELS: Record<(typeof EXERCISE_KINDS)[number], string> = {
  rhythm: "Rhythm",
  lead: "Lead",
  chords: "Chords",
  technique: "Technique",
};

const numberOrNaN = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

const AddForm = ({ onAdded, onFailed }: { onAdded: (exercise: GuitarExercise) => void; onFailed: () => void }) => {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<(typeof EXERCISE_KINDS)[number]>("rhythm");
  const [target, setTarget] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = ExerciseCreate.safeParse({ name, kind, targetBpm: numberOrNaN(target) });
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setBusy(true);
    try {
      onAdded(await createExercise(parsed.data));
      setName("");
      setTarget("");
    } catch {
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label="Add exercise" onSubmit={submit} noValidate className="stack-lg">
      <TextField label="Name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} error={invalid && name.trim() === "" ? "Give the exercise a name." : ""} />
      <div className="field">
        <label htmlFor="exercise-kind" className="field-label t-footnote">
          Kind
        </label>
        <select id="exercise-kind" value={kind} onChange={(event) => setKind(event.target.value as (typeof EXERCISE_KINDS)[number])} className="field-control">
          {EXERCISE_KINDS.map((value) => (
            <option key={value} value={value}>
              {KIND_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <TextField
        label="Target BPM"
        type="number"
        inputMode="numeric"
        min={20}
        max={300}
        value={target}
        onChange={(event) => setTarget(event.target.value)}
        error={invalid && !ExerciseCreate.shape.targetBpm.safeParse(numberOrNaN(target)).success ? BPM_HINT : ""}
      />
      <Button type="submit" disabled={busy} className="btn-block">
        Add exercise
      </Button>
    </form>
  );
};

const TempoForm = ({ exercise, onLogged, onFailed }: { exercise: GuitarExercise; onLogged: () => void; onFailed: () => void }) => {
  const [bpm, setBpm] = useState("");
  const [clean, setClean] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = TempoLogCreate.safeParse({ bpm: numberOrNaN(bpm), clean });
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setBusy(true);
    try {
      await logTempo(exercise.id, parsed.data);
      setBpm("");
      onLogged();
    } catch {
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label={`Log tempo for ${exercise.name}`} onSubmit={submit} noValidate className="exercise-tempo">
      <TextField label="BPM" type="number" inputMode="numeric" min={20} max={300} value={bpm} onChange={(event) => setBpm(event.target.value)} error={invalid ? BPM_HINT : ""} />
      <label className="exercise-clean t-subhead">
        <input type="checkbox" checked={clean} onChange={(event) => setClean(event.target.checked)} />
        <span>Clean</span>
      </label>
      <Button type="submit" disabled={busy}>
        Log
      </Button>
    </form>
  );
};

export const ExercisesCard = () => {
  const [exercises, setExercises] = useState<GuitarExercise[]>([]);
  const [details, setDetails] = useState<Record<string, TempoDetail>>({});
  const [error, setError] = useState("");

  const loadDetail = async (id: string) => {
    try {
      const detail = await getTempo(id);
      setDetails((current) => ({ ...current, [id]: detail }));
    } catch {
      return;
    }
  };

  useEffect(() => {
    let live = true;
    listExercises().then(
      (list) => {
        if (!live) return;
        setExercises(list);
        list.forEach((exercise) => void loadDetail(exercise.id));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const failed = () => setError(GENERIC_FAILURE);

  const added = (exercise: GuitarExercise) => {
    setError("");
    setExercises((current) => [...current, exercise]);
    void loadDetail(exercise.id);
  };

  const logged = (id: string) => {
    setError("");
    void loadDetail(id);
  };

  const remove = async (exercise: GuitarExercise) => {
    setError("");
    try {
      await deleteExercise(exercise.id);
      setExercises((current) => current.filter((candidate) => candidate.id !== exercise.id));
    } catch {
      failed();
    }
  };

  return (
    <div className="stack-lg">
      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}
      <AddForm
        onAdded={added}
        onFailed={failed}
      />
      <ul aria-label="Exercises" className="revise-list">
        {exercises.map((exercise) => {
          const detail = details[exercise.id];
          return (
            <li key={exercise.id} className="revise-item">
              <div className="revise-item-head">
                <span className="t-callout">{exercise.name}</span>
                <Button className="btn-quiet" aria-label={`Delete ${exercise.name}`} onClick={() => void remove(exercise)}>
                  Delete
                </Button>
              </div>
              <p className="t-subhead c-2 exercise-meta">
                <span>
                  {KIND_LABELS[exercise.kind]} · target {exercise.targetBpm} BPM
                </span>
                {detail && detail.best !== null && <span className="num">Best {detail.best} BPM</span>}
                {detail && detail.suggested !== null && <span className="num">Suggested {detail.suggested} BPM</span>}
              </p>
              <TempoForm exercise={exercise} onLogged={() => logged(exercise.id)} onFailed={failed} />
            </li>
          );
        })}
      </ul>
    </div>
  );
};
