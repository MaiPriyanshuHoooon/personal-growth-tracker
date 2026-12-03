import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Heart, X } from "lucide-react";
import { comboMultiplier, levelOf, newGame, pop, step, type Bubble, type Game } from "./bubbleRules";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { Button } from "../components/Button";
import "./bubble-pop.css";

const BEST_KEY = "pgt-bubble-best";

const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
};

const saveBest = (score: number) => {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    return;
  }
};

const LABEL: Record<Bubble["kind"], string> = {
  plain: "Bubble",
  tiny: "Tiny bubble, 3 points",
  gold: "Gold bubble, 5 points",
  thorn: "Thorn bubble, avoid",
  ice: "Ice bubble, slows time",
};

type Flash = { x: number; y: number; text: string; key: number };

export const BubblePop = ({ onClose, host }: { onClose: () => void; host?: HTMLElement | null | undefined }) => {
  const [game, setGame] = useState<Game>(newGame);
  const [best, setBest] = useState(readBest);
  const [flash, setFlash] = useState<Flash | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const motionAllowed = useMotionAllowed();
  const playing = !game.over;

  useEffect(() => {
    if (!playing) return;
    const moving = motionAllowed();
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = Math.min(64, now - last);
      last = now;
      const box = { width: field.current?.clientWidth || 320, height: field.current?.clientHeight || 200 };
      if (!document.hidden) setGame((current) => step(current, elapsed, now, { moving, random: Math.random, ...box }));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, motionAllowed]);

  useEffect(() => {
    if (game.over && game.score > best) {
      setBest(game.score);
      saveBest(game.score);
    }
  }, [game.over, game.score, best]);

  const popBubble = (bubble: Bubble) => {
    setGame((current) => {
      const next = pop(current, bubble.id, performance.now());
      setFlash({ x: bubble.x, y: bubble.y, text: bubble.kind === "thorn" ? "Ouch" : `+${next.score - current.score}`, key: bubble.id });
      return next;
    });
  };

  const width = field.current?.clientWidth ?? 320;
  const height = field.current?.clientHeight ?? 200;
  const frozen = game.frozenUntil > performance.now();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bubble pop"
      className={`bubble-game${frozen ? " is-frozen" : ""}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="bubble-hud t-callout">
        <span>Score {game.score}</span>
        <span>Level {levelOf(game.score)}</span>
        {game.combo >= 3 && <span className="bubble-combo">Combo ×{comboMultiplier(game.combo)}</span>}
        <span className="bubble-lives" aria-label={`${game.lives} lives`}>
          {[0, 1, 2].map((slot) => (
            <Heart key={slot} aria-hidden="true" className={slot < game.lives ? "is-full" : ""} />
          ))}
        </span>
        <span className="c-2">Best {best}</span>
        <button type="button" className="bubble-close" aria-label="Close game" autoFocus onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>
      <div ref={field} className="bubble-field">
        {game.bubbles.map((bubble) => (
          <button
            key={bubble.id}
            type="button"
            className="bubble"
            data-kind={bubble.kind}
            aria-label={LABEL[bubble.kind]}
            style={{ width: bubble.size, height: bubble.size, transform: `translate3d(${bubble.x * width - bubble.size / 2}px, ${bubble.y * height - bubble.size / 2}px, 0)` }}
            onPointerDown={(event) => {
              event.preventDefault();
              popBubble(bubble);
            }}
            onClick={(event) => {
              if (event.detail === 0) popBubble(bubble);
            }}
          />
        ))}
        {flash && (
          <span key={flash.key} className="bubble-flash t-headline" style={{ transform: `translate3d(${flash.x * width}px, ${flash.y * height}px, 0)` }} aria-hidden="true">
            {flash.text}
          </span>
        )}
        {!playing && (
          <div className="bubble-start" aria-live="polite">
            <p className="t-title2">
              Score {game.score}
              {game.score >= best && game.score > 0 ? " · new best" : ""}
            </p>
            <p className="t-subhead c-2">Gold is 5, tiny is 3, ice slows time. Skip the thorns. Bubbles bump each other.</p>
            <Button onClick={() => setGame(newGame())}>Play again</Button>
          </div>
        )}
      </div>
    </div>,
    host ?? document.body,
  );
};
