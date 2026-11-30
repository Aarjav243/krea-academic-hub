import { exportQuizCsv } from "@/data/quizzes";

// The quiz results as a CSV download (New Quizzes "Exports" tab).
export async function GET(_req: Request, ctx: RouteContext<"/courses/[id]/quizzes/[q]/export">) {
  const { id, q } = await ctx.params;
  const { text, name } = await exportQuizCsv(Number(id), Number(q));
  return new Response(text, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
}
