import CoursePage from "@/components/CoursePage";
import { ModuleProgress } from "@/components/ModulesView";
import { loadModuleProgress } from "@/data/modules";

export default async function Progress({ params }: PageProps<"/courses/[id]/modules/progress">) {
  const data = await loadModuleProgress(Number((await params).id));
  return <CoursePage><ModuleProgress data={data} /></CoursePage>;
}
