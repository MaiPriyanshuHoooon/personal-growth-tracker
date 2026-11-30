import { createCareerRepo } from "./repo.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";

export const createCareerService = (db: Db, clock: Clock) => createCareerRepo(db, clock);
