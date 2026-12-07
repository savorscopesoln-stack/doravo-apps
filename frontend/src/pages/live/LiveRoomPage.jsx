import React, { useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import API from "../../api";
import LiveRoom from "../../components/live/LiveRoom";
import { tokenApi, LEARNER_KEY, CREATOR_KEY } from "../../components/live/liveUtil";

/* The live classroom page (update 35).
   /live/room/:id   school users (teacher, student, office observer) — school login, NavBar stays.
   /learn/room/:id  public learners (?as=learner, default) and Doravo creators (?as=creator) — their own logins. */
export default function LiveRoomPage({ audience = "school" }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const as = params.get("as") || "learner";
  const api = useMemo(() => (audience === "school" ? API : tokenApi(as === "creator" ? CREATOR_KEY : LEARNER_KEY)), [audience, as]);
  const back = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(audience === "school" ? "/" : as === "creator" ? "/contribute" : "/learn");
  };
  return <LiveRoom key={id} api={api} sessionId={Number(id)} onExit={back} exitLabel="Back" />;
}
