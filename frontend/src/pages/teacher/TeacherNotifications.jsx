import React from "react";
import { Bell } from "lucide-react";
import NotificationInbox from "../../components/NotificationInbox";
import { Screen, PageHeader } from "../../components/dashboard/DashboardKit";

export default function TeacherNotifications() {
  return (
    <Screen>
      <PageHeader title="Notifications" desc="Alerts from the admin portal and the system." Icon={Bell} />
      <NotificationInbox />
    </Screen>
  );
}
