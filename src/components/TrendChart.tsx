// TGPA as a bar per term and CGPA as a line over them (0 to 10), with every value printed. Plain SVG: no chart library needed.
type Point = { number: number; tgpa: number | null; cgpa: number | null };
const GREEN = "#0B874B";

export default function TrendChart({ terms }: { terms: Point[] }) {
  const W = 720, H = 270, L = 36, R = 12, T = 26, B = 30;
  const step = (W - L - R) / terms.length;
  const x = (i: number) => L + step * (i + 0.5);
  const y = (v: number) => T + ((10 - v) * (H - T - B)) / 10;
  const bar = Math.min(56, step * 0.55);
  const cgpa = terms.flatMap((t, i) => (t.cgpa === null ? [] : [{ i, v: t.cgpa }]));
  const summary = terms.map((t) => `Term ${t.number}: TGPA ${t.tgpa ?? "none"}, CGPA ${t.cgpa ?? "none"}`).join(". ");
  return (
    <div className="k-card max-w-3xl p-5">
      <div className="mb-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink">
        <span className="inline-flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm bg-brand/25 ring-1 ring-inset ring-brand/50" /><strong>TGPA</strong> that term</span>
        <span className="inline-flex items-center gap-2">
          <svg aria-hidden width={22} height={12}><line x1={0} x2={22} y1={6} y2={6} stroke={GREEN} strokeWidth={2.5} /><circle cx={11} cy={6} r={4} fill={GREEN} stroke="#fff" strokeWidth={1.5} /></svg>
          <strong>CGPA</strong> overall, up to that term
        </span>
      </div>
      <svg role="img" aria-label={`TGPA and CGPA by term. ${summary}`} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
        {[0, 2, 4, 6, 8, 10].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} strokeWidth={1} style={{ stroke: "var(--line)" }} strokeDasharray={v ? "3 4" : undefined} />
            <text x={L - 8} y={y(v) + 4} fontSize={11} textAnchor="end" style={{ fill: "var(--muted)" }}>{v}</text>
          </g>
        ))}
        {terms.map((t, i) => (
          <g key={t.number}>
            <title>{`Term ${t.number}: TGPA ${t.tgpa ?? "none"}, CGPA ${t.cgpa ?? "none"}`}</title>
            {t.tgpa !== null && (
              <>
                <rect x={x(i) - bar / 2} y={y(t.tgpa)} width={bar} height={y(0) - y(t.tgpa)} rx={6} style={{ fill: "var(--brand)" }} fillOpacity={0.22} />
                <text x={x(i)} y={y(0) - 10} fontSize={13} fontWeight={700} textAnchor="middle" style={{ fill: "var(--brand)" }}>{t.tgpa.toFixed(2)}</text>
              </>
            )}
            <text x={x(i)} y={H - 8} fontSize={12} textAnchor="middle" style={{ fill: "var(--muted)" }}>Term {t.number}</text>
          </g>
        ))}
        <polyline points={cgpa.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} fill="none" stroke={GREEN} strokeWidth={2.5} strokeLinejoin="round" />
        {cgpa.map((p) => (
          <g key={p.i}>
            <circle cx={x(p.i)} cy={y(p.v)} r={5} fill={GREEN} stroke="#fff" strokeWidth={2} />
            <text x={x(p.i)} y={y(p.v) - 10} fontSize={12} fontWeight={700} textAnchor="middle" fill={GREEN} stroke="#fff" strokeWidth={3} paintOrder="stroke">{p.v.toFixed(2)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
