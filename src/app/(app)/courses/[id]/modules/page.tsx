import CoursePage from "@/components/CoursePage";
import ModulesView from "@/components/ModulesView";
import { loadModules } from "@/data/modules";

export default async function Modules({ params, searchParams }: PageProps<"/courses/[id]/modules">) {
  const data = await loadModules(Number((await params).id));
  const locked = Number((await searchParams).locked) || null;
  return <CoursePage><ModulesView data={data} lockedItem={locked} /></CoursePage>;
}
