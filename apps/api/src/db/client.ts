import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema.js";

let cached: ReturnType<typeof createDb> | undefined;

const createDb = (url: string) => {
  const pool = new Pool({ connectionString: url });
  pool.on("error", (error: Error) => console.error("db pool error", error.name));
  return drizzle({ client: pool, schema });
};

export const getDb = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (cached ??= createDb(url));
};
