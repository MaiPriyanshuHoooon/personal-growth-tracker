import { vercelApp } from "../apps/api/src/vercel.js";

export const GET = vercelApp.fetch;
export const POST = vercelApp.fetch;
export const PUT = vercelApp.fetch;
export const PATCH = vercelApp.fetch;
export const DELETE = vercelApp.fetch;
export const OPTIONS = vercelApp.fetch;
