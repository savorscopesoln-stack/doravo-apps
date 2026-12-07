import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Radio, Search, BookOpen } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, Tabs, ConfirmProvider } from "../../components/dashboard/DashboardKit";
import { Catalog, ClassPage, MyClasses } from "../../components/live/LearnParts";

/* /student/live (update 35): the student's live classes — their school's classrooms and public classes
   they joined — plus the public catalogue, where a school student can enrol or pay with M-Pesa using
   their school login. */
export default function StudentLive() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("mine");
  const [open, setOpen] = useState(null);
  const join = (sessionId) => navigate(`/live/room/${sessionId}`);
  return (
    <ConfirmProvider>
      <Screen>
        <PageHeader title="Live Classes" Icon={Radio} desc="Join your teachers' live lessons, open lesson recaps and find more classes taught by teachers across Kenya." />
        {open ? (
          <ClassPage api={API} id={open} signedIn onJoin={join} onBack={() => setOpen(null)} />
        ) : (
          <>
            <div data-guide="live-student-tabs" style={{ marginBottom: 14 }}>
              <Tabs value={tab} onChange={setTab} tabs={[{ key: "mine", label: "My live classes", Icon: BookOpen }, { key: "find", label: "Find a class", Icon: Search }]} />
            </div>
            {tab === "mine" ? <MyClasses api={API} onJoin={join} onOpenClass={setOpen} onBrowse={() => setTab("find")} /> : <Catalog api={API} onOpen={setOpen} />}
          </>
        )}
      </Screen>
    </ConfirmProvider>
  );
}
