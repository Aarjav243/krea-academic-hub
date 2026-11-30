// Discussions and one rubric for every running course (tasks.md 3.4 and 3.7): a pinned introductions thread with replies, a closed reading thread, and now and then an anonymous one.
// No random numbers, so adding this never changes any other made-up data. No graded discussions here: those would add assignments, and the gradebook story is fixed.
import { DEMO_TODAY, type Plan } from "./plan";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export type DiscussionSeed = {
  rubrics: { id: number; sectionId: number; title: string }[];
  criteria: { id: number; rubricId: number; position: number; description: string; points: number; ratings: { points: number; description: string }[] }[];
  discussions: { id: number; sectionId: number; title: string; bodyHtml: string; authorId: number; anonymous: string; allowLiking: boolean; pinned: boolean; closed: boolean; createdAt: Date }[];
  entries: { id: number; discussionId: number; parentId: number | null; authorId: number; bodyHtml: string; anonymous: boolean; createdAt: Date }[];
  likes: { entryId: number; userId: number }[];
};

const RATINGS = (top: number) => [
  { points: top, description: "Full marks" },
  { points: top / 2, description: "Partly there" },
  { points: 0, description: "Not shown" },
];

export function buildDiscussions(plan: Plan): DiscussionSeed {
  const out: DiscussionSeed = { rubrics: [], criteria: [], discussions: [], entries: [], likes: [] };
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId && x.studentIds.length >= 3)) {
    const course = plan.courses.find((c) => c.id === s.courseId)!;
    const [a, b, c] = s.studentIds;

    const rubric = { id: out.rubrics.length + 1, sectionId: s.id, title: "Written work rubric" };
    out.rubrics.push(rubric);
    [["Argument", 6], ["Evidence", 4]].forEach(([description, points], i) =>
      out.criteria.push({ id: out.criteria.length + 1, rubricId: rubric.id, position: i, description: description as string, points: points as number, ratings: RATINGS(points as number) }),
    );

    const thread = (title: string, bodyHtml: string, daysAgo: number, extra: Partial<DiscussionSeed["discussions"][number]> = {}) => {
      const d = { id: out.discussions.length + 1, sectionId: s.id, title, bodyHtml, authorId: s.teacherId, anonymous: "off", allowLiking: false, pinned: false, closed: false, createdAt: new Date(DEMO_TODAY.getTime() - daysAgo * DAY), ...extra };
      out.discussions.push(d);
      return d;
    };
    const post = (d: { id: number; createdAt: Date }, authorId: number, text: string, hoursLater: number, parentId: number | null = null, anonymous = false) => {
      const e = { id: out.entries.length + 1, discussionId: d.id, parentId, authorId, bodyHtml: `<p>${text}</p>`, anonymous, createdAt: new Date(d.createdAt.getTime() + hoursLater * HOUR) };
      out.entries.push(e);
      return e;
    };

    const intro = thread("Introduce yourself", `<p>Tell the class your name and one thing you want to learn in ${course.title}.</p>`, 13, { pinned: true, allowLiking: true });
    const first = post(intro, a, "I want to understand how the ideas here apply outside the classroom.", 3);
    const second = post(intro, b, "I am hoping to get better at writing about this subject.", 5);
    post(intro, s.teacherId, "Welcome. Those are both good goals. We will come back to them at the end of term.", 8, first.id);
    post(intro, c, "Same here. Happy to study together.", 9, first.id);
    out.likes.push({ entryId: first.id, userId: b }, { entryId: first.id, userId: c }, { entryId: second.id, userId: a });

    const reading = thread("Week 1 reading: your reflections", "<p>This thread is now closed. Thank you for your thoughtful posts.</p>", 10, { closed: true });
    const reflection = post(reading, b, "The second half of the reading was the clearest part for me.", 4);
    post(reading, s.teacherId, "Good point. Look again at how the author uses the example.", 20, reflection.id);

    if (s.id % 4 === 0) {
      const ask = thread("Ask a question anonymously", "<p>You can post here without your name showing to the class. Your teacher can still see who wrote it.</p>", 6, { anonymous: "partial" });
      const q = post(ask, c, "I did not follow the last example. Could someone explain it again?", 2, null, true);
      post(ask, s.teacherId, "Good question. I will go through it at the start of the next class.", 6, q.id);
    }
  }
  return out;
}
