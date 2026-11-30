import CoursePage from "@/components/CoursePage";
import MarksRuleForm from "@/components/MarksRuleForm";
import SettingsView from "@/components/SettingsView";
import { loadSettings } from "@/data/course-settings";
import { loadMarksRule } from "@/data/gradebook";

export default async function CourseSettings({ params }: PageProps<"/courses/[id]/settings">) {
  const id = Number((await params).id);
  const [data, { rule, canEdit }] = await Promise.all([loadSettings(id), loadMarksRule(id)]);
  return (
    <CoursePage>
      <SettingsView data={data}><MarksRuleForm key={JSON.stringify(rule)} sectionId={id} rule={rule} canEdit={canEdit} /></SettingsView>
    </CoursePage>
  );
}
