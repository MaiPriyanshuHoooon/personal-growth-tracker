import { useEffect, useRef, useState, type FormEvent } from "react";
import { SkeletonCard } from "../components/SkeletonCard";
import { APPLICATION_STAGES, ApplicationCreate, type Application } from "@pgt/contracts";
import { Ellipsis } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { createApplication, deleteApplication, listApplications, updateApplication } from "../lib/api";
import { snappy } from "../lib/motion";
import "../revision/revision.css";
import "./career.css";

type Stage = (typeof APPLICATION_STAGES)[number];

const GENERIC_FAILURE = "Something went wrong. Try again.";

const STAGE_LABELS: Record<Stage, string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  screen: "Screen",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

const byPosition = (a: Application, b: Application) => a.position - b.position;

const MoveMenu = ({ application, onMove }: { application: Application; onMove: (stage: Stage) => void }) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const step = (direction: number) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + direction + items.length) % items.length]?.focus();
  };

  return (
    <div className="move" onBlur={(event) => open && !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <button
        ref={trigger}
        type="button"
        aria-label={`Move ${application.company}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="icon-btn"
      >
        <Ellipsis aria-hidden="true" />
      </button>
      {open && (
        <motion.ul
          ref={menu}
          role="menu"
          aria-label={`Move ${application.company} to`}
          className="menu"
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={snappy}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            step(event.key === "ArrowDown" ? 1 : -1);
          }}
        >
          {APPLICATION_STAGES.filter((stage) => stage !== application.stage).map((stage) => (
            <li key={stage} role="none">
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setOpen(false);
                  onMove(stage);
                }}
              >
                {STAGE_LABELS[stage]}
              </button>
            </li>
          ))}
        </motion.ul>
      )}
    </div>
  );
};

const AddForm = ({ onAdded, onFailed }: { onAdded: (application: Application) => void; onFailed: () => void }) => {
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [stage, setStage] = useState<Stage>("wishlist");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = ApplicationCreate.safeParse({ company, role, stage });
    if (!parsed.success) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setBusy(true);
    try {
      onAdded(await createApplication(parsed.data));
      setCompany("");
      setRole("");
    } catch {
      onFailed();
    } finally {
      setBusy(false);
    }
  };

  const hint = (value: string) => (invalid && !ApplicationCreate.shape.company.safeParse(value).success ? "Enter 1 to 80 characters." : "");

  return (
    <form aria-label="Add application" onSubmit={submit} noValidate className="career-add">
      <TextField label="Company" value={company} maxLength={200} onChange={(event) => setCompany(event.target.value)} error={hint(company)} />
      <TextField label="Role" value={role} maxLength={200} onChange={(event) => setRole(event.target.value)} error={hint(role)} />
      <div className="field">
        <label htmlFor="career-stage" className="field-label t-footnote">
          Stage
        </label>
        <select id="career-stage" value={stage} onChange={(event) => setStage(event.target.value as Stage)} className="field-control">
          {APPLICATION_STAGES.map((value) => (
            <option key={value} value={value}>
              {STAGE_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={busy}>
        Add
      </Button>
    </form>
  );
};

export const CareerBoard = () => {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    listApplications().then(
      (list) => {
        if (live) setApplications(list);
      },
      () => {
        if (live) {
          setApplications([]);
          setError(GENERIC_FAILURE);
        }
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const failed = () => setError(GENERIC_FAILURE);

  const added = (application: Application) => {
    setError("");
    setApplications((current) => [...(current ?? []), application]);
  };

  const move = async (application: Application, stage: Stage) => {
    setError("");
    try {
      const updated = await updateApplication(application.id, { stage });
      setApplications((current) => (current ?? []).map((candidate) => (candidate.id === updated.id ? updated : candidate)));
    } catch {
      failed();
    }
  };

  const remove = async (application: Application) => {
    setError("");
    try {
      await deleteApplication(application.id);
      setApplications((current) => (current ?? []).filter((candidate) => candidate.id !== application.id));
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
      <AddForm onAdded={added} onFailed={failed} />
      {applications === null ? (
        <div className="career-board">
          {APPLICATION_STAGES.map((stage) => (
            <SkeletonCard key={stage} className="career-skeleton" lines={2} />
          ))}
        </div>
      ) : (
      <div className="career-board">
        {APPLICATION_STAGES.map((stage) => {
          const inStage = applications.filter((application) => application.stage === stage).sort(byPosition);
          return (
            <section key={stage} className="career-column">
              <h3 className="t-callout">{`${STAGE_LABELS[stage]} (${inStage.length})`}</h3>
              <ul aria-label={STAGE_LABELS[stage]} className="career-list">
                {inStage.map((application) => (
                  <li key={application.id} className="career-card">
                    <span className="t-callout">{application.company}</span>
                    <span className="t-subhead c-2">{application.role}</span>
                    <div className="career-card-actions">
                      <MoveMenu application={application} onMove={(next) => void move(application, next)} />
                      <Button className="btn-quiet" aria-label={`Delete ${application.company}`} onClick={() => void remove(application)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      )}
    </div>
  );
};
