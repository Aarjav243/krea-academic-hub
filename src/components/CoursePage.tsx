// A course page body with the optional right sidebar (Canvas: To Do, Coming Up, Recent Feedback).
export default function CoursePage({ sidebar, children }: { sidebar?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="course-page" style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
      {sidebar && <aside style={{ width: 280, flexShrink: 0 }}>{sidebar}</aside>}
    </div>
  );
}
