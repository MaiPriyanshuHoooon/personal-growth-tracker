import { useEffect, useRef, useState, type FormEvent } from "react";
import { METRIC_TYPES, MetricCreate, type MetricDefinition } from "@pgt/contracts";
import { Button } from "./Button";
import { TextField } from "./TextField";
import { createMetric, deleteMetric, listMetrics } from "../lib/api";

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type MetricsPanelProps = { trackId: string; trackName: string };

export const MetricsPanel = ({ trackId, trackName }: MetricsPanelProps) => {
  const [metrics, setMetrics] = useState<MetricDefinition[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [label, setLabel] = useState("");
  const [type, setType] = useState<MetricDefinition["type"]>("number");
  const [unit, setUnit] = useState("");
  const [labelError, setLabelError] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MetricDefinition | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listMetrics(trackId).then(setMetrics, () => setLoadFailed(true));
  }, [trackId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = MetricCreate.safeParse({ label, type, unit });
    if (!parsed.success) {
      setLabelError("Give the metric a label of up to 40 characters.");
      labelRef.current?.focus();
      return;
    }
    setLabelError("");
    setFailed(false);
    setBusy(true);
    try {
      const created = await createMetric(trackId, parsed.data);
      setMetrics((current) => [...(current ?? []), created]);
      setLabel("");
      setUnit("");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setFailed(false);
    setBusy(true);
    try {
      await deleteMetric(trackId, pendingDelete.id);
      setMetrics((current) => current?.filter((m) => m.id !== pendingDelete.id) ?? null);
      setPendingDelete(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="track-panel stack-lg">
      {loadFailed && (
        <p role="alert" className="field-error t-subhead">
          Couldn't load the metrics. Try again in a moment.
        </p>
      )}
      {metrics?.length === 0 && (
        <p role="status" className="t-subhead c-2">
          No metrics yet. Add one below.
        </p>
      )}
      {metrics && metrics.length > 0 && (
        <ul aria-label={`Metrics for ${trackName}`} className="rows">
          {metrics.map((metric) => (
            <li key={metric.id} className="track-row">
              <span className="t-body track-name">{metric.label}</span>
              <span className="chip">{metric.type}</span>
              {metric.unit && <span className="t-subhead c-2">{metric.unit}</span>}
              <Button aria-label={`Delete ${metric.label}`} onClick={() => { setFailed(false); setPendingDelete(metric); }}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
      {pendingDelete && (
        <div className="track-panel stack-lg">
          <p className="t-subhead">This removes the metric from the track.</p>
          <div className="track-actions">
            <Button disabled={busy} onClick={confirmDelete}>
              Delete metric
            </Button>
            <Button onClick={() => setPendingDelete(null)}>Cancel</Button>
          </div>
        </div>
      )}
      <form aria-label={`New metric for ${trackName}`} onSubmit={submit} noValidate className="stack-lg">
        <TextField
          ref={labelRef}
          label="Label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          error={labelError}
          autoComplete="off"
        />
        <div className="field">
          <label htmlFor={`metric-type-${trackId}`} className="field-label t-footnote">
            Type
          </label>
          <select
            id={`metric-type-${trackId}`}
            value={type}
            onChange={(event) => setType(event.target.value as MetricDefinition["type"])}
            className="field-control"
          >
            {METRIC_TYPES.map((value) => (
              <option key={value} value={value}>
                {capitalised(value)}
              </option>
            ))}
          </select>
        </div>
        <TextField label="Unit" value={unit} onChange={(event) => setUnit(event.target.value)} autoComplete="off" />
        <Button type="submit" disabled={busy}>
          Add metric
        </Button>
      </form>
      {failed && (
        <p role="alert" className="field-error t-subhead">
          Couldn't save that change. Try again.
        </p>
      )}
    </div>
  );
};
