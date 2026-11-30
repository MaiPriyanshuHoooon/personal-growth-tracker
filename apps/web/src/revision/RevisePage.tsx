import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CardCreate, GapCreate, GapToCard, type Card, type DueResponse, type GapItem } from "@pgt/contracts";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { TextField } from "../components/TextField";
import { createCard, createGap, gapToCard, getDue, listGaps, reviewCard } from "../lib/api";
import "./revision.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";

const weekdayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short" });
const weekdayOf = (date: string) => weekdayFormat.format(new Date(`${date}T00:00:00Z`));

type Upcoming = DueResponse["upcoming"];

const Strip = ({ upcoming }: { upcoming: Upcoming }) => (
  <ul aria-label="Next 7 days" className="revise-strip">
    {upcoming.map((day) => (
      <li key={day.date} data-busy={day.count > 0} className="revise-day">
        <span className="t-footnote c-3">{weekdayOf(day.date)}</span>
        <span className="t-headline num">{day.count}</span>
      </li>
    ))}
  </ul>
);

const Session = ({ card, onGrade }: { card: Card; onGrade: (grade: "pass" | "miss") => void }) => {
  const [revealed, setRevealed] = useState(false);
  const actions = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (revealed) actions.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [revealed]);

  return (
    <div className="stack-lg">
      <div className="card-head">
        <span className="t-footnote c-3">{card.topic}</span>
        {card.resolveFromBlank && <span className="revise-badge t-footnote">Re-solve from blank</span>}
      </div>
      <p className="t-title3 revise-front">{card.front}</p>
      {revealed && <p className="t-body revise-back">{card.back}</p>}
      <div ref={actions} className="revise-actions">
        {revealed ? (
          <>
            <Button onClick={() => onGrade("pass")}>Got it</Button>
            <Button onClick={() => onGrade("miss")}>Missed</Button>
          </>
        ) : (
          <Button onClick={() => setRevealed(true)}>Show answer</Button>
        )}
      </div>
    </div>
  );
};

const AddCardForm = ({ onCreated, onFailed }: { onCreated: () => void; onFailed: () => void }) => {
  const [topic, setTopic] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { topic: topic.trim(), front: front.trim(), back: back.trim() };
    if (!CardCreate.safeParse(input).success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setSaving(true);
    try {
      await createCard(input);
      setTopic("");
      setFront("");
      setBack("");
      onCreated();
    } catch {
      onFailed();
    } finally {
      setSaving(false);
    }
  };

  const error = invalid ? "Fill in all three. Topic is up to 80 characters." : "";

  return (
    <form aria-label="Add card" onSubmit={submit} noValidate className="stack-lg">
      <h2 className="t-headline">Add card</h2>
      <TextField label="Topic" value={topic} onChange={(event) => setTopic(event.target.value)} autoComplete="off" error={error} />
      <TextField label="Front" value={front} onChange={(event) => setFront(event.target.value)} autoComplete="off" />
      <TextField label="Back" value={back} onChange={(event) => setBack(event.target.value)} autoComplete="off" />
      <Button type="submit" disabled={saving} className="btn-block">
        Add
      </Button>
    </form>
  );
};

const MakeCardForm = ({ gap, onDone, onFailed, onCancel }: { gap: GapItem; onDone: () => void; onFailed: () => void; onCancel: () => void }) => {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { front: front.trim(), back: back.trim() };
    if (!GapToCard.safeParse(input).success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setSaving(true);
    try {
      await gapToCard(gap.id, input);
      onDone();
    } catch {
      onFailed();
      setSaving(false);
    }
  };

  return (
    <form aria-label={`Make card from ${gap.topic}`} onSubmit={submit} noValidate className="stack-lg">
      <TextField label="Front" value={front} onChange={(event) => setFront(event.target.value)} autoComplete="off" error={invalid ? "Fill in both sides." : ""} />
      <TextField label="Back" value={back} onChange={(event) => setBack(event.target.value)} autoComplete="off" />
      <div className="revise-actions">
        <Button type="submit" disabled={saving}>
          Save card
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
};

const GapRow = ({ gap, onCarded, onFailed }: { gap: GapItem; onCarded: () => void; onFailed: () => void }) => {
  const [making, setMaking] = useState(false);

  return (
    <li className="revise-item">
      <div className="revise-item-head">
        <span className="t-callout">{gap.topic}</span>
        {gap.status === "open" && !making && <Button onClick={() => setMaking(true)}>Make card</Button>}
        {gap.status === "carded" && <span className="t-footnote c-3">Carded</span>}
      </div>
      {gap.note && <p className="t-subhead c-2">{gap.note}</p>}
      {making && gap.status === "open" && (
        <MakeCardForm
          gap={gap}
          onDone={() => {
            setMaking(false);
            onCarded();
          }}
          onFailed={onFailed}
          onCancel={() => setMaking(false)}
        />
      )}
    </li>
  );
};

const AddGapForm = ({ onCreated, onFailed }: { onCreated: () => void; onFailed: () => void }) => {
  const [topic, setTopic] = useState("");
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { topic: topic.trim(), note: note.trim() };
    if (!GapCreate.safeParse(input).success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setSaving(true);
    try {
      await createGap(input);
      setTopic("");
      setNote("");
      onCreated();
    } catch {
      onFailed();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form aria-label="Add gap" onSubmit={submit} noValidate className="stack-lg">
      <TextField label="Topic" value={topic} onChange={(event) => setTopic(event.target.value)} autoComplete="off" error={invalid ? "Give the gap a topic of up to 80 characters." : ""} />
      <TextField label="Note" value={note} onChange={(event) => setNote(event.target.value)} autoComplete="off" />
      <Button type="submit" disabled={saving} className="btn-block">
        Add gap
      </Button>
    </form>
  );
};

export const RevisePage = ({ today }: { today: string }) => {
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [cumulative, setCumulative] = useState<Card[]>([]);
  const [upcoming, setUpcoming] = useState<Upcoming>([]);
  const [gaps, setGaps] = useState<GapItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getDue(today).then(
      (due) => {
        if (!live) return;
        setQueue(due.due);
        setCumulative(due.cumulative);
        setUpcoming(due.upcoming);
      },
      () => live && setError("Couldn't load your revision. Try again in a moment."),
    );
    return () => {
      live = false;
    };
  }, [today]);

  const refreshGaps = useCallback(() => {
    listGaps().then(setGaps, () => setError("Couldn't load your gaps. Try again in a moment."));
  }, []);

  useEffect(refreshGaps, [refreshGaps]);

  const refreshUpcoming = () => {
    getDue(today).then(
      (due) => {
        setCumulative(due.cumulative);
        setUpcoming(due.upcoming);
      },
      () => setError(GENERIC_FAILURE),
    );
  };

  const grade = (card: Card, result: "pass" | "miss") => {
    setError("");
    setQueue((current) => (current ?? []).filter((candidate) => candidate.id !== card.id));
    reviewCard(card.id, result).catch(() => {
      setQueue((current) => [card, ...(current ?? [])]);
      setError(GENERIC_FAILURE);
    });
  };

  const current = queue?.[0];

  return (
    <>
      {error && (
        <p role="alert" className="field-error t-subhead span-2">
          {error}
        </p>
      )}
      <GlassCard className="span-2 stack-lg" label="Revision session">
        <h2 className="t-headline">Due today</h2>
        {current ? (
          <Session key={current.id} card={current} onGrade={(result) => grade(current, result)} />
        ) : (
          queue && <p className="t-subhead c-2">All caught up</p>
        )}
      </GlassCard>

      {upcoming.length > 0 && (
        <GlassCard className="span-2 stack-lg" label="Upcoming">
          <h2 className="t-headline">Next 7 days</h2>
          <Strip upcoming={upcoming} />
        </GlassCard>
      )}

      {cumulative.length > 0 && (
        <GlassCard className="span-2 stack-lg" label="Cumulative">
          <h2 className="t-headline">Cumulative review</h2>
          <ul className="revise-list">
            {cumulative.map((card) => (
              <li key={card.id} className="revise-item">
                <span className="t-footnote c-3">{card.topic}</span>
                <span className="t-body">{card.front}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      <GlassCard className="span-2">
        <AddCardForm
          onCreated={refreshUpcoming}
          onFailed={() => setError("Couldn't save the card. Try again.")}
        />
      </GlassCard>

      <GlassCard className="span-2 stack-lg" label="Gaps">
        <h2 className="t-headline">Gaps</h2>
        {gaps.length > 0 && (
          <ul aria-label="Gap list" className="revise-list">
            {gaps.map((gap) => (
              <GapRow
                key={gap.id}
                gap={gap}
                onCarded={() => {
                  refreshGaps();
                  refreshUpcoming();
                }}
                onFailed={() => setError("Couldn't save the card. Try again.")}
              />
            ))}
          </ul>
        )}
        <AddGapForm onCreated={refreshGaps} onFailed={() => setError("Couldn't save the gap. Try again.")} />
      </GlassCard>
    </>
  );
};
