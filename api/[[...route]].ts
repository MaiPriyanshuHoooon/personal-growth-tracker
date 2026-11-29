import { handle } from "hono/vercel";
import { vercelApp } from "../apps/api/src/vercel";

export const config = { runtime: "nodejs" };

export default handle(vercelApp);
