// Pure rules for the Account pages: which notices a person turned off, the profile limits, and the fake QR picture.

export const NOTICE_KINDS = [
  { kind: "new_assignment", label: "New assignment" },
  { kind: "graded", label: "Grade posted or changed" },
  { kind: "announcement", label: "New announcement" },
  { kind: "announcement_reply", label: "Reply to your announcement" },
  { kind: "leave_decision", label: "Leave decision" },
  { kind: "shared_content", label: "Content shared with you" },
  { kind: "report", label: "Discussion post reported" },
  { kind: "feedback_reminder", label: "Course feedback reminder" },
] as const;

const KNOWN = new Set<string>(NOTICE_KINDS.map((k) => k.kind));

// Saved as a comma list ("graded,announcement"); unknown names are ignored.
export const offKinds = (saved: string) => new Set(saved.split(",").filter((k) => KNOWN.has(k)));

// Drops the rows whose person turned that kind off. `off` maps a person to their turned-off kinds.
export const keepNotices = <T extends { userId: number; kind: string }>(rows: T[], off: Map<number, Set<string>>) =>
  rows.filter((r) => !off.get(r.userId)?.has(r.kind));

export type Profile = { pronouns: string; bio: string; links: { title: string; url: string }[] };

// Trim and limit. Links must be web links (http or https), never javascript: or similar.
export function cleanProfile(p: Profile): Profile {
  const links = p.links
    .map((l) => ({ title: l.title.trim(), url: l.url.trim() }))
    .filter((l) => /^https?:\/\//i.test(l.url))
    .map((l) => ({ title: (l.title || l.url).slice(0, 60), url: l.url.slice(0, 300) }))
    .slice(0, 5);
  return { pronouns: p.pronouns.trim().slice(0, 40), bio: p.bio.trim().slice(0, 500), links };
}

// A picture that looks like a QR code but is not one: the same grid for the same person. Demo only.
export function fakeQr(seed: number, n = 25): boolean[][] {
  let x = (seed * 2654435761) >>> 0 || 1;
  const bit = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return (x & 1) === 1; };
  const finder = (r: number, c: number) => {
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const dr = r - r0, dc = c - c0;
      if (dr >= 0 && dr < 7 && dc >= 0 && dc < 7) return dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
    }
    return null;
  };
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => finder(r, c) ?? bit()));
}
