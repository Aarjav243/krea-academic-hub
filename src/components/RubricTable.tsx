import type { Criterion } from "@/lib/rubrics";
import { ratingFor } from "@/lib/rubrics";

const cell = { border: "1px solid var(--border)", padding: 8, verticalAlign: "top" as const, textAlign: "left" as const };

// A rubric as a grid: one row per criterion, one cell per rating. With `scores`, the chosen rating is highlighted and a score between ratings is shown in words.
export default function RubricTable({ title, criteria, scores, comments, outcomes }: { title: string; criteria: Criterion[]; scores?: Record<number, number>; comments?: Record<number, string>; outcomes?: Record<number, string> }) {
  return (
    <table aria-label={`Rubric: ${title}`} style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead><tr><th scope="col" style={cell}>Criteria</th><th scope="col" style={cell}>Ratings</th><th scope="col" style={{ ...cell, width: 80 }}>Points</th></tr></thead>
      <tbody>
        {criteria.map((c) => {
          const got = scores?.[c.id];
          const chosen = got == null ? null : ratingFor(c, got);
          return (
            <tr key={c.id}>
              <th scope="row" style={{ ...cell, fontWeight: 700 }}>{c.description}{c.outcomeId != null && outcomes?.[c.outcomeId] && <div style={{ fontWeight: 400, fontSize: 13 }}>Outcome: {outcomes[c.outcomeId]}</div>}</th>
              <td style={cell}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {c.ratings.map((r, i) => {
                    const on = chosen === r;
                    return (
                      <div key={i} aria-current={on ? "true" : undefined} style={{ border: `${on ? 2 : 1}px solid ${on ? "var(--brand)" : "var(--border)"}`, background: on ? "var(--brand-soft)" : undefined, borderRadius: 4, padding: 6, minWidth: 110 }}>
                        <strong>{r.points} pts</strong>
                        <div>{r.description}</div>
                      </div>
                    );
                  })}
                </div>
                {got != null && !chosen && <p>Scored {got} points (between ratings).</p>}
                {comments?.[c.id] && <p><em>{comments[c.id]}</em></p>}
              </td>
              <td style={cell}>{got != null ? `${got} / ${c.points}` : `${c.points} pts`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
