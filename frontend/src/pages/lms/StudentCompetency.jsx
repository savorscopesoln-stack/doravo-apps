import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Target } from "lucide-react";
import API from "../../api";
import UpgradePrompt from "../../components/UpgradePrompt";
import { errText, isModuleNotLicensed } from "./lmsUtil";
import { Notice, Skeleton, LmsPage } from "./lmsKit";
import CompetencyView from "./CompetencyView";

/* Learner outcome mastery (L9.4c, S115) at /student/courses/:courseId/outcomes. Frontend only. Backend (flag lms_competency; student only, active enrolment, own evidence only):
   GET /lms/courses/:id/learn/competency -> { rule:{minEvidence,text,...}, outcomes:[...] } (409 TOO_MUCH_EVIDENCE has a message). Online only (no device copy). */

export default function StudentCompetency() {
  const { courseId } = useParams();
  const [data, setData] = useState(null), [state, setState] = useState("loading"), [msg, setMsg] = useState(null); // loading | ready | unlicensed | error
  const load = useCallback(async () => {
    try { const r = await API.get(`/lms/courses/${courseId}/learn/competency`); setData(r.data || {}); setMsg(null); setState("ready"); }
    catch (e) { if (isModuleNotLicensed(e)) setState("unlicensed"); else { setMsg({ ok: false, text: errText(e, "Could not load your outcomes.") }); setState("error"); } }
  }, [courseId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  if (state === "unlicensed") return <UpgradePrompt module="lms" />;
  return (
    <LmsPage back={{ to: `/student/courses/${courseId}/learn`, label: "Lessons" }} title="My outcomes" desc="What your marked work and graded quizzes show so far. Practice quizzes do not count." Icon={Target}>
      <Notice msg={msg} />
      {state === "loading" ? <Skeleton rows={3} /> : state === "error" ? <button type="button" className="dc-btn dc-btn-secondary" onClick={() => { setState("loading"); setMsg(null); load(); }}>Try again</button>
        : <CompetencyView rule={data?.rule} outcomes={data?.outcomes} minEvidence={data?.rule?.minEvidence} />}
    </LmsPage>
  );
}
