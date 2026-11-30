// Small pieces for the modern screens: a soft status badge and a round initials avatar.
const TONES = {
  red: "bg-red-50 text-red-700 ring-red-200",
  green: "bg-green-50 text-green-700 ring-green-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  blue: "bg-brand-soft text-brand ring-blue-200",
  grey: "bg-soft text-muted ring-line",
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = "grey", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

const HUES = ["#2B5A9A", "#0B874B", "#9B2B6E", "#C23C2B", "#7B5EA7", "#0E7C86", "#8A5A00"];

// Same name, same colour, every time.
export function Initials({ name, size = 36 }: { name: string; size?: number }) {
  const letters = name.replace(/^(Dr|Prof)\.?\s+/, "").split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";
  const hue = HUES[[...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % HUES.length];
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: hue, fontSize: size * 0.38 }}>
      {letters}
    </span>
  );
}
