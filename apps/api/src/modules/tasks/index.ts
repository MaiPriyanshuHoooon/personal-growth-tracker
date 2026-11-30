import { createTasksRepo, type Clock } from "./repo.js";
import type { Db } from "../tracks/repo.js";

export { DayFullError, istToday, type Clock } from "./repo.js";

export const createTasksService = (db: Db, clock: Clock) => createTasksRepo(db, clock);
