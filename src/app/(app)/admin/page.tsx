import Link from "next/link";
import AdminTabs from "@/components/AdminTabs";
import { loadAdminHome } from "@/data/admin";

const card = "rounded-lg border border-line bg-card p-4";
const Stat = ({ label, value }: { label: string; value: number | null }) => (
  <div className={card}><div className="text-2xl font-semibold">{value ?? "–"}</div><div className="text-sm text-muted">{label}</div></div>
);

// Admin overview (6.5): counts, below-75% by discipline, leave waiting, final grades submitted or pending per section.
export default async function AdminHomePage() {
  const d = await loadAdminHome();
  return (
    <main style={{ padding: 24 }}>
      <AdminTabs title="Admin" who={d.who} />
      <div className="grid max-w-5xl gap-6">
        <p className="text-sm text-muted">This term, as of {d.today}.{d.who === "hod" && " Your discipline only."}</p>
        <section aria-label="Counts" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Students" value={d.counts.students} />
          <Stat label="Professors" value={d.counts.professors} />
          <Stat label="TAs" value={d.counts.tas} />
          <Stat label="Courses" value={d.counts.courses} />
          <Stat label="Sections" value={d.counts.sections} />
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section aria-label="Below 75 percent" className={card}>
            <h2 className="mb-2 text-lg font-semibold">Attendance below 75%</h2>
            {d.byDiscipline.length === 0 && <p className="text-sm text-muted">Nobody is below 75%.</p>}
            <ul className="grid gap-1 text-sm">
              {d.byDiscipline.map((x) => <li key={x.name}>{x.name}: <strong>{x.students}</strong> student{x.students === 1 ? "" : "s"} ({x.pairs} course{x.pairs === 1 ? "" : "s"})</li>)}
            </ul>
            <p className="mt-2 text-sm"><Link className="text-brand underline" href="/admin/reports">Open the full report</Link></p>
          </section>
          {d.pendingLeave !== null && (
            <section aria-label="Leave waiting" className={card}>
              <h2 className="mb-2 text-lg font-semibold">Leave requests waiting</h2>
              <p className="text-2xl font-semibold">{d.pendingLeave}</p>
              <p className="mt-2 text-sm"><Link className="text-brand underline" href="/admin/leave">Open the queue</Link></p>
            </section>
          )}
        </div>

        <section aria-label="Final grades" className={card}>
          <h2 className="mb-1 text-lg font-semibold">Final grades per section</h2>
          <p className="mb-2 text-sm text-muted">{d.gradeTotals.submitted} submitted · {d.gradeTotals.partly} partly · {d.gradeTotals.pending} pending</p>
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-line"><th className="py-1.5">Section</th><th>Students</th><th>Graded</th><th>State</th></tr></thead>
            <tbody>
              {d.grades.map((g) => <tr key={g.sectionId} className="border-b border-line"><td className="py-1.5">{g.name}</td><td>{g.students}</td><td>{g.graded}</td><td>{g.state}</td></tr>)}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
