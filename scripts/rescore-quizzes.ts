// npm run rescore-quizzes  -> marks every finished quiz attempt again after a marking fix. Safe to run twice (the second run changes nothing).
import { db } from "@/lib/db";
import { rescoreFinishedAttempts } from "@/lib/quizzes-data";

async function main() {
  const admin = await db.siteRole.findFirst({ where: { kind: "ADMIN" } });
  if (!admin) throw new Error("No admin user found to put the grade changes under.");
  console.log(await rescoreFinishedAttempts({ actorId: admin.userId, now: new Date() }));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
