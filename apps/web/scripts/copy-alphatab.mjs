import { cp, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [join(here, "..", "node_modules"), join(here, "..", "..", "..", "node_modules")];
const modules = candidates.find((dir) => existsSync(join(dir, "@coderline", "alphatab", "dist", "font")));
if (!modules) throw new Error("@coderline/alphatab is not installed");

const target = join(here, "..", "public", "alphatab", "font");
await mkdir(target, { recursive: true });
await cp(join(modules, "@coderline", "alphatab", "dist", "font"), target, { recursive: true });
