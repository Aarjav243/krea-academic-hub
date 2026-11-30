// npm run seed  -> always reseed.   Without --force (npm run demo) -> only when the database is empty or the seed changed.
import { ensureSeeded, saveSnapshot, seedDatabase } from "@/seed/insert";

async function main() {
  const t0 = Date.now();
  let what: string;
  if (process.argv.includes("--force")) {
    await seedDatabase();
    saveSnapshot();
    what = "reseeded";
  } else {
    what = await ensureSeeded();
  }
  console.log(`Demo data: ${what} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
