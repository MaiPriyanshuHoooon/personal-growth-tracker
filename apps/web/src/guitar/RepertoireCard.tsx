import { useEffect, useState, type FormEvent } from "react";
import { REPERTOIRE_STATUSES, RepertoireCreate, type RepertoireItem } from "@pgt/contracts";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { createRepertoire, deleteRepertoire, listRepertoire, updateRepertoire } from "../lib/api";

const GENERIC_FAILURE = "Something went wrong. Try again.";

type Status = (typeof REPERTOIRE_STATUSES)[number];

const STATUS_LABELS: Record<Status, string> = {
  learning: "Learning",
  polishing: "Polishing",
  performance_ready: "Performance ready",
};

const AddForm = ({ onAdded, onFailed }: { onAdded: (song: RepertoireItem) => void; onFailed: () => void }) => {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [tabUrl, setTabUrl] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { title, artist, ...(tabUrl.trim() === "" ? {} : { tabUrl: tabUrl.trim() }) };
    if (!RepertoireCreate.safeParse(input).success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setBusy(true);
    try {
      onAdded(await createRepertoire(input));
      setTitle("");
      setArtist("");
      setTabUrl("");
    } catch {
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label="Add song" onSubmit={submit} noValidate className="stack-lg">
      <TextField label="Title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} error={invalid && title.trim() === "" ? "Give the song a title." : ""} />
      <TextField label="Artist" value={artist} maxLength={80} onChange={(event) => setArtist(event.target.value)} />
      <TextField
        label="Tab URL"
        type="url"
        value={tabUrl}
        onChange={(event) => setTabUrl(event.target.value)}
        error={invalid && tabUrl.trim() !== "" && !RepertoireCreate.shape.tabUrl.safeParse(tabUrl.trim()).success ? "Use an https link." : ""}
      />
      <Button type="submit" disabled={busy} className="btn-block">
        Add song
      </Button>
    </form>
  );
};

export const RepertoireCard = () => {
  const [songs, setSongs] = useState<RepertoireItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    listRepertoire().then(
      (list) => live && setSongs(list),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const replace = (updated: RepertoireItem) => setSongs((current) => current.map((song) => (song.id === updated.id ? updated : song)));

  const setStatus = async (song: RepertoireItem, status: Status) => {
    setError("");
    try {
      replace(await updateRepertoire(song.id, { status }));
    } catch {
      setError(GENERIC_FAILURE);
    }
  };

  const remove = async (song: RepertoireItem) => {
    setError("");
    try {
      await deleteRepertoire(song.id);
      setSongs((current) => current.filter((candidate) => candidate.id !== song.id));
    } catch {
      setError(GENERIC_FAILURE);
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
        onAdded={(song) => {
          setError("");
          setSongs((current) => [...current, song]);
        }}
        onFailed={() => setError(GENERIC_FAILURE)}
      />
      <ul aria-label="Songs" className="revise-list">
        {songs.map((song) => (
          <li key={song.id} className="revise-item">
            <div className="revise-item-head">
              <span className="grid-tight">
                <span className="t-callout">{song.title}</span>
                {song.artist && <span className="t-subhead c-2">{song.artist}</span>}
              </span>
              <span className="revise-actions">
                {song.tabUrl && (
                  <a href={song.tabUrl} target="_blank" rel="noopener noreferrer" className="song-link t-subhead">
                    Tab
                  </a>
                )}
                <Button className="btn-quiet" aria-label={`Delete ${song.title}`} onClick={() => void remove(song)}>
                  Delete
                </Button>
              </span>
            </div>
            <div role="radiogroup" aria-label={`Status for ${song.title}`} className="seg song-status">
              {REPERTOIRE_STATUSES.map((status) => (
                <label key={status} className="seg-opt">
                  <input type="radio" name={`status-${song.id}`} className="sr-only" checked={song.status === status} onChange={() => void setStatus(song, status)} />
                  <span>{STATUS_LABELS[status]}</span>
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
