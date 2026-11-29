import { z } from "zod";

export const HealthResponse = z.object({ status: z.literal("ok") });
export type HealthResponse = z.infer<typeof HealthResponse>;

export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().min(1).default("127.0.0.1"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().optional(),
});
export type ApiEnv = z.infer<typeof ApiEnv>;

export const TRACK_TEMPLATES = ["course", "skill", "habit", "project", "reading", "blank"] as const;
export const TRACK_COLORS = ["azure", "spruce", "ember", "violet", "crimson"] as const;

const TrackName = z.string().trim().min(1).max(80);

export const Track = z.object({
  id: z.uuid(),
  name: TrackName,
  template: z.enum(TRACK_TEMPLATES),
  color: z.enum(TRACK_COLORS),
  parentId: z.uuid().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Track = z.infer<typeof Track>;

export const TrackCreate = z.object({
  name: TrackName,
  template: z.enum(TRACK_TEMPLATES),
  color: z.enum(TRACK_COLORS),
  parentId: z.uuid().optional(),
});
export type TrackCreate = z.infer<typeof TrackCreate>;

export const TrackUpdate = z
  .object({ name: TrackName, color: z.enum(TRACK_COLORS), parentId: z.uuid().nullable() })
  .partial();
export type TrackUpdate = z.infer<typeof TrackUpdate>;
