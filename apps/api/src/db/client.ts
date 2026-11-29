import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema.js";

let cached: ReturnType<typeof createDb> | undefined;

const createDb = (url: string) => drizzle(neon(url), { schema });

export const getDb = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (cached ??= createDb(url));
};
