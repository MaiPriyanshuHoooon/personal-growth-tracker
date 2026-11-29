import { serve } from "@hono/node-server";
import { ApiEnv } from "@pgt/contracts";
import { app } from "./app.js";

const { API_PORT, HOST } = ApiEnv.parse(process.env);
serve({ fetch: app.fetch, port: API_PORT, hostname: HOST }, (info) => {
  console.log(`api listening on ${info.address}:${info.port}`);
});
