export const snappy = { type: "spring", stiffness: 500, damping: 35 } as const;
export const settle = { type: "spring", bounce: 0, duration: 0.45 } as const;
export const pop = { type: "spring", bounce: 0.35, duration: 0.4 } as const;
export const ring = { type: "spring", bounce: 0.12, duration: 1.2 } as const;
export const press = { scaleX: 1.04, scaleY: 0.96 } as const;

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
} as const;

export const rise = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: settle },
} as const;
