import { createTracksRepo, type Db } from "./repo.js";

export type { Db } from "./repo.js";
export { DuplicateMetricError, TrackHasTasksError } from "./repo.js";

export const createTracksService = (db: Db) => createTracksRepo(db);
