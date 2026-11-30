import { authorize, sectionTarget } from "@/lib/authorize";
import { listDrive } from "@/lib/drive-data";

// Google Drive demo (5.4). Everyone in the course sees what is shared with it and their own made-up Drive.
export async function loadDrive(sectionId: number) {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  return { sectionId, ...(await listDrive(sectionId, actor.id)) };
}
