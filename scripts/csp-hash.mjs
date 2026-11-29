import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../apps/web/index.html", import.meta.url), "utf8");
const [, script] = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/.exec(html);
console.log(`'sha256-${createHash("sha256").update(script, "utf8").digest("base64")}'`);
