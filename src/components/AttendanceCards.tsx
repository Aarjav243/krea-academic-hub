"use client";

import Link from "next/link";
import { Heading, Pill, ProgressBar, Text, View } from "./ui";
import type { Summary } from "./AttendanceReport";

type Card = { sectionId: number; code: string; name: string; stats: Summary };

// One card per course: classes held, present, absent, a % bar, and an eligibility badge (75% is the line).
export default function AttendanceCards({ cards }: { cards: Card[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
      {cards.map(({ sectionId, name, stats }) => (
        <View key={sectionId} as="section" borderWidth="small" borderRadius="medium" padding="medium" aria-label={name}>
          <Heading level="h3" margin="0 0 x-small">
            <Link href={`/attendance/${sectionId}`}>{name}</Link>
          </Heading>
          <Pill color={stats.eligible ? "success" : "danger"} margin="0 0 small">{stats.eligible ? "Eligible" : "Not eligible"}</Pill>
          <ProgressBar screenReaderLabel={`${name} attendance`} valueNow={stats.pct ?? 0} valueMax={100} renderValue={() => (stats.pct === null ? "No classes yet" : `${stats.pct}%`)} formatScreenReaderValue={() => (stats.pct === null ? "No classes yet" : `${stats.pct} percent`)} meterColor={stats.eligible ? "success" : "danger"} />
          <Text as="p" size="small" color="secondary">
            {stats.held} classes held · {stats.present} present · {stats.leave} on leave · {stats.absent} absent
          </Text>
        </View>
      ))}
    </div>
  );
}
