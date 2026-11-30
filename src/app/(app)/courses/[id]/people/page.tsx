import CoursePage from "@/components/CoursePage";
import PeopleView from "@/components/PeopleView";
import { loadPeople } from "@/data/people";

export default async function People({ params }: PageProps<"/courses/[id]/people">) {
  return <CoursePage><PeopleView data={await loadPeople(Number((await params).id))} /></CoursePage>;
}
