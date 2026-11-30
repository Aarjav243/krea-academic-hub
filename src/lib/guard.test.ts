import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Every data loader (src/data) and server action (src/actions) must check permission with authorize(),
// or say "// public:" on purpose (login pages). Pages and components may not touch the database.

const exportRe = /export (?:async function (\w+)|const (\w+) = async)/g;

export function unguarded(source: string): string[] {
  const starts = [...source.matchAll(exportRe)];
  return starts
    .map((m, i) => ({ name: m[1] ?? m[2], body: source.slice(m.index, starts[i + 1]?.index ?? source.length) }))
    .filter(({ body }) => !body.includes("authorize(") && !body.includes("// public:"))
    .map(({ name }) => name);
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });
}

test("the scanner catches a loader that skips authorize()", () => {
  const bad = `
    export async function good() { await authorize("course.view", {}); }
    export async function skipped() { return db.user.findMany(); }
    export const alsoSkipped = async () => db.user.findMany();
    export async function login() { // public: nobody is signed in yet
    }`;
  expect(unguarded(bad)).toEqual(["skipped", "alsoSkipped"]);
});

test("every exported loader and action calls authorize()", () => {
  const offenders = [...files("src/data"), ...files("src/actions")].flatMap((f) =>
    unguarded(readFileSync(f, "utf8")).map((name) => `${f}: ${name}`),
  );
  expect(offenders).toEqual([]);
});

test("pages and components never import the database directly", () => {
  const offenders = [...files("src/app"), ...files("src/components")].filter((f) =>
    /from ["']@\/lib\/db["']/.test(readFileSync(f, "utf8")),
  );
  expect(offenders).toEqual([]);
});
