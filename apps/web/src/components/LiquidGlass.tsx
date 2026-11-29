import { useEffect, useRef, type ComponentProps, type ElementType } from "react";
import { motion } from "motion/react";
import { useSpecular } from "../lib/useSpecular";

const parts = { div: motion.div, nav: motion.nav, fieldset: motion.fieldset, button: motion.button } as const;
type Tag = keyof typeof parts;
type Size = "sm" | "bar" | "sheet";

type Props<T extends Tag> = { as?: T; size?: Size; refract?: boolean } & ComponentProps<(typeof parts)[T]>;

export const LiquidGlass = <T extends Tag = "div">({ as, size = "bar", refract = false, className = "", ...rest }: Props<T>) => {
  const ref = useRef<HTMLElement>(null);
  useSpecular(ref);
  const Part = parts[as ?? "div"] as ElementType;
  return <Part ref={ref} className={`liquid liquid-${size}${refract ? " liquid-refract" : ""} ${className}`} {...rest} />;
};

export const LiquidDefs = () => {
  useEffect(() => {
    const ok = typeof CSS !== "undefined" && CSS.supports("backdrop-filter", "url(#lg-refract)");
    document.documentElement.classList.toggle("lg-refract", ok);
    return () => document.documentElement.classList.remove("lg-refract");
  }, []);

  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" className="lg-defs">
      <filter id="lg-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="12" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
};
