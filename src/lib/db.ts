import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

const WRITES_AFTER_CREATE = ["update", "updateMany", "upsert", "delete", "deleteMany"];
const DELETES = ["delete", "deleteMany"];

// Grade, attendance, final-grade and change history are only ever added (intent.md section 4, rule 3).
// Enrollment rows are never deleted; a drop is a status change.
// ponytail: guards top-level calls only, not nested writes or raw SQL. Add a DB trigger if that matters.
const BLOCKED: Record<string, string[]> = {
  GradeEntry: WRITES_AFTER_CREATE,
  AttendanceEntry: WRITES_AFTER_CREATE,
  FinalGradeEntry: WRITES_AFTER_CREATE,
  EnrollmentChange: WRITES_AFTER_CREATE,
  ChangeLog: WRITES_AFTER_CREATE,
  Enrollment: DELETES,
};

function makeClient() {
  const base = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }),
  });
  return base.$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (BLOCKED[model]?.includes(operation)) {
            throw new Error(`${model} is append-only: ${operation} is not allowed`);
          }
          return query(args);
        },
      },
    },
  });
}

// One client per process; Next dev hot-reload would otherwise open a new one per edit.
const g = globalThis as unknown as { prisma?: ReturnType<typeof makeClient> };

export const db = g.prisma ?? makeClient();

if (process.env.NODE_ENV !== "production") g.prisma = db;
