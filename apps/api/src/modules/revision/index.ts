import { createRevisionRepo } from "./repo.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";

export const createRevisionService = (db: Db, clock: Clock) => createRevisionRepo(db, clock);
