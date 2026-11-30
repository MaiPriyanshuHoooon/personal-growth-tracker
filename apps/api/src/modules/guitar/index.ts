import { createGuitarRepo } from "./repo.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";

export const createGuitarService = (db: Db, clock: Clock) => createGuitarRepo(db, clock);

export { bestCleanBpm, bpmFlat } from "./domain/progress.js";
