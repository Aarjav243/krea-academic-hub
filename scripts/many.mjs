// npm run start:many -> runs several copies of the built app on one port, so a server with many cores uses all of them.
// WORKERS=4 picks how many (default: one per core). Extra arguments go to `next start`, e.g. -p 4000.
import cluster from "node:cluster";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import Database from "better-sqlite3";

const require = createRequire(import.meta.url);
const copies = Number(process.env.WORKERS) || availableParallelism();

// WAL mode: people can read while someone saves. It is stored in the database file, so setting it once here is enough.
const file = (process.env.DATABASE_URL ?? "file:./prisma/dev.db").replace(/^file:/, "");
const raw = new Database(file);
raw.pragma("journal_mode = WAL");
raw.close();

cluster.schedulingPolicy = cluster.SCHED_RR; // take turns; without it Windows hands most visitors to one copy
// keepAliveTimeout: keep idle connections 65 s (Node's 5 s default closed them just as quiz autosaves, sent every few seconds, reused them)
cluster.setupPrimary({ exec: require.resolve("next/dist/bin/next"), args: ["start", "--keepAliveTimeout", "65000", ...process.argv.slice(2)] });
const born = new Map();
const start = () => born.set(cluster.fork().id, Date.now());
for (let i = 0; i < copies; i++) start();
console.log(`Started ${copies} copies of the app.`);

cluster.on("exit", (w, code) => {
  if (Date.now() - born.get(w.id) < 15_000) { // died right after starting: a broken build or a busy port, so restarting would only loop
    console.error(`An app copy stopped while starting (code ${code}). Stopping all.`);
    process.exit(1);
  }
  console.error(`An app copy stopped (code ${code}); starting a new one.`);
  start();
});
