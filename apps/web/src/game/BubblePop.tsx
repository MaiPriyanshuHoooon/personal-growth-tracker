import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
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

export const BubblePop = () => {
  const [game, setGame] = useState<Game | null>(null);
  const [best, setBest] = useState(readBest);
  const [flash, setFlash] = useState<{
    x: number;
    y: number;
    text: string;
    key: number;
  } | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const motionAllowed = useMotionAllowed();
  const playing = game !== null && !game.over;

  useEffect(() => {
    if (!playing) return;
    const moving = motionAllowed();
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = Math.min(64, now - last);
      last = now;
      const box = { width: field.current?.clientWidth || 320, height: field.current?.clientHeight || 200 };
      if (!document.hidden) setGame((current) => (current ? step(current, elapsed, now, { moving, random: Math.random, ...box }) : current));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, motionAllowed]);

  useEffect(() => {
    if (game?.over && game.score > best) {
      setBest(game.score);
      saveBest(game.score);
    }
  }, [game?.over, game?.score, best]);

  const popBubble = (bubble: Bubble) => {
    setGame((current) => {
      if (!current) return current;
      const next = pop(current, bubble.id, performance.now());
      const gained = next.score - current.score;
      setFlash({
        x: bubble.x,
        y: bubble.y,
        text: bubble.kind === "thorn" ? "Ouch" : `+${gained}`,
        key: bubble.id,
      });
      return next;
    });
  };

  const width = field.current?.clientWidth ?? 320;
  const height = field.current?.clientHeight ?? 220;
  const frozen = game !== null && game.frozenUntil > performance.now();

  return (
    <section aria-label="Bubble pop" className="bubble-game">
      <div className="bubble-hud t-footnote">
        <span>Score {game?.score ?? 0}</span>
        <span>Level {levelOf(game?.score ?? 0)}</span>
        {game && game.combo >= 3 && <span className="bubble-combo">Combo ×{comboMultiplier(game.combo)}</span>}
        <span className="bubble-lives" aria-label={`${game?.lives ?? 3} lives`}>
          {[0, 1, 2].map((slot) => (
            <Heart key={slot} aria-hidden="true" className={slot < (game?.lives ?? 3) ? "is-full" : ""} />
          ))}
        </span>
        <span className="c-2">Best {best}</span>
      </div>
      <div ref={field} className={`bubble-field${frozen ? " is-frozen" : ""}`}>
        {game?.bubbles.map((bubble) => (
          <button
            key={bubble.id}
            type="button"
            className="bubble"
            data-kind={bubble.kind}
            aria-label={LABEL[bubble.kind]}
            style={{
              width: bubble.size,
              height: bubble.size,
              transform: `translate3d(${bubble.x * width - bubble.size / 2}px, ${bubble.y * height - bubble.size / 2}px, 0)`,
            }}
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
          <span
            key={flash.key}
            className="bubble-flash t-headline"
            style={{
              transform: `translate3d(${flash.x * width}px, ${flash.y * height}px, 0)`,
            }}
            aria-hidden="true"
          >
            {flash.text}
          </span>
        )}
        {!playing && (
          <div className="bubble-start" aria-live="polite">
            {game?.over && (
              <p className="t-headline">
                Score {game.score}
                {game.score >= best && game.score > 0 ? " · new best" : ""}
              </p>
            )}
            <p className="t-footnote c-2">Pop bubbles. Gold is 5, tiny is 3, ice slows time. Skip the thorns.</p>
            <Button onClick={() => setGame(newGame())}>{game ? "Play again" : "Play Bubble pop"}</Button>
          </div>
        )}
      </div>
    </section>
  );
};
