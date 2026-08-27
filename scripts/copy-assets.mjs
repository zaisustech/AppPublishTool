import { cp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// tsc only compiles .ts files; the template pack's .html/.md files must be
// copied alongside the compiled renderer so the runtime's relative path
// lookup (dist/src/screenshots/templates) resolves the same way it does
// when running against src/ directly (tsx) or under vitest.
await cp(
  path.join(projectRoot, "src", "screenshots", "templates"),
  path.join(projectRoot, "dist", "src", "screenshots", "templates"),
  { recursive: true }
);
console.log("Copied src/screenshots/templates -> dist/src/screenshots/templates");

// Mirroring schemas/ under dist/ keeps the "__dirname/../../schemas" lookup
// in manifestValidation.ts correct at both source depth (src/screenshots/*)
// and compiled depth (dist/src/screenshots/*) without any code branching.
await cp(path.join(projectRoot, "schemas"), path.join(projectRoot, "dist", "schemas"), {
  recursive: true,
});
console.log("Copied schemas -> dist/schemas");
