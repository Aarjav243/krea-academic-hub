"use client";

import { useState } from "react";
import { Heading, Pill, Table, Tabs, Text } from "./ui";
import FeedbackForm from "./FeedbackForm";
import AttendanceReport from "./AttendanceReport";
import type { ReportRow } from "@/lib/attendance-view";
import type { Summary } from "./AttendanceReport";

type Props = {
  schedule: { id: number; day: string; time: string; room: string }[];
  stats: Summary; rows: ReportRow[]; marks: number; maxMarks: number; ruleText: string; feedback: string; form: { sectionId: number; label: string } | null;
};

// The course overview in the student's Attendance section: Schedule, Attendance Report, Result, Feedback.
export default function CourseAttendanceView({ schedule, stats, rows, marks, maxMarks, ruleText, feedback, form }: Props) {
  const [tab, setTab] = useState("schedule");
  return (
    <Tabs onRequestTabChange={(_e, t) => setTab(String(t.id))}>
      <Tabs.Panel id="schedule" renderTitle="Schedule" isSelected={tab === "schedule"}>
        {schedule.length ? (
          <Table caption="Weekly schedule">
            <Table.Head><Table.Row><Table.ColHeader id="day">Day</Table.ColHeader><Table.ColHeader id="time">Time</Table.ColHeader><Table.ColHeader id="room">Room</Table.ColHeader></Table.Row></Table.Head>
            <Table.Body>{schedule.map((s) => <Table.Row key={s.id}><Table.RowHeader>{s.day}</Table.RowHeader><Table.Cell>{s.time}</Table.Cell><Table.Cell>{s.room}</Table.Cell></Table.Row>)}</Table.Body>
          </Table>
        ) : <Text as="p">No classes are scheduled.</Text>}
      </Tabs.Panel>
      <Tabs.Panel id="report" renderTitle="Attendance Report" isSelected={tab === "report"}>
        {rows.length ? <AttendanceReport rows={rows} stats={stats} fileName="attendance.csv" /> : <Text as="p">Attendance shows up after the first class.</Text>}
      </Tabs.Panel>
      <Tabs.Panel id="result" renderTitle="Result" isSelected={tab === "result"}>
        <Heading level="h2" margin="0 0 x-small">{stats.pct === null ? "No classes yet" : `${stats.pct}% attendance`}</Heading>
        <Pill color={stats.eligible ? "success" : "danger"} margin="0 0 small">{stats.eligible ? "Eligible for the exam" : "Not eligible for the exam (below 75%)"}</Pill>
        <Text as="p">{ruleText}</Text>
        {maxMarks > 0 && <Text as="p" weight="bold">Attendance marks: {marks} out of {maxMarks}</Text>}
      </Tabs.Panel>
      <Tabs.Panel id="feedback" renderTitle="Feedback" isSelected={tab === "feedback"}>
        <Text as="p">{feedback}</Text>
        {form && <FeedbackForm sectionId={form.sectionId} label={form.label} />}
      </Tabs.Panel>
    </Tabs>
  );
}
