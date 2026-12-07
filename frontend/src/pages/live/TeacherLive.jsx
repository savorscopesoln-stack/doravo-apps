import React from "react";
import { Radio } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, ConfirmProvider } from "../../components/dashboard/DashboardKit";
import LiveManager from "../../components/live/LiveManager";

/* /teacher/live (update 35): the teacher's classrooms — school classrooms (module "live") and, with a
   verified creator account, public classes sold at the teacher's own price. */
const roomPath = (sessionId) => `/live/room/${sessionId}`;
export default function TeacherLive() {
  return (
    <ConfirmProvider>
      <Screen>
        <PageHeader title="Live Classes" Icon={Radio}
          desc="Teach live online: share your screen, present notes page by page, use the whiteboard, run polls and let students speak. Attendance is taken for you." />
        <LiveManager api={API} roomPath={roomPath} />
      </Screen>
    </ConfirmProvider>
  );
}
