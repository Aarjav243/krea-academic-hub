import AllCourses from "@/components/AllCourses";
import { loadAllCourses } from "@/data/courses";

export default async function Courses() {
  return <AllCourses data={await loadAllCourses()} />;
}
