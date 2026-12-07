import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import { AlertTriangle, UserCheck, LogOut } from "lucide-react";
import { AuthScreen, Button } from "../components/dashboard/DashboardKit";
import { clearSignedInData } from "../utils/deviceKeep";

/* =========================================================
   COMPLETE PROFILE (STUDENTS)
   Shown right after a student's first (forced) password change —
   see App.jsx's ProtectedRoute and api.js's response interceptor,
   both of which bounce here whenever the logged-in account has
   profileIncomplete=true. They're stuck here until they fill in
   their details, then they're sent on to their normal dashboard.

   Name and admission number are set by staff at registration and
   are never editable here — everything else on the Students row
   is fair game.
========================================================= */
export default function CompleteProfile() {
  const [studentClass, setStudentClass] = useState("");
  const [gender, setGender] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [assessmentNumber, setAssessmentNumber] = useState("");

  // Classes come from the school's Classes table so students pick one
  // instead of typing it. Uses the /student/profile/classes route since
  // that's the only path a profile-incomplete student is allowed to hit.
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        setClassesLoading(true);
        setClassesError(false);
        const res = await API.get("/student/profile/classes");
        setClasses(res.data || []);
      } catch (err) {
        console.log("LOAD CLASSES ERROR:", err);
        setClassesError(true);
      } finally {
        setClassesLoading(false);
      }
    })();
  }, []);

  const classOptions = classes
    .map((c) => c.name ?? c.class_name)
    .filter(Boolean);

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (!studentClass.trim() || !gender.trim() || !email.trim() || !phone.trim() || !assessmentNumber.trim()) {
      setError("Class, gender, email, phone, and assessment number are required.");
      return;
    }

    try {
      setLoading(true);

      const res = await API.put("/student/profile", {
        studentClass: studentClass.trim(),
        gender: gender.trim(),
        email: email.trim(),
        phone: phone.trim(),
        assessmentNumber: assessmentNumber.trim(),
      });

      // Fresh token/user (old token still had profileIncomplete
      // baked in) — swap both in so we stop being bounced back here.
      const { token, user: freshUser } = res.data || {};
      if (token) localStorage.setItem("token", token);

      const user = freshUser || { ...getUser(), profileIncomplete: false };
      localStorage.setItem("user", JSON.stringify(user));

      navigate("/student", { replace: true });
    } catch (err) {
      console.log("COMPLETE PROFILE ERROR:", err);
      setError(err.response?.data?.message || "Could not save profile. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearSignedInData(); // keeps the device's exam-mode schedule and offline key (utils/deviceKeep.js)
    navigate("/login", { replace: true });
  };

  const user = getUser();

  return (
    <AuthScreen wide statement="Finish setting up your student account.">
      <div>
        <h1 className="dc-auth-title">Complete your profile</h1>
        <p className="dc-auth-desc">
          Fill in your details to continue. Your name and admission number were set by the school and can't be changed here.
        </p>
      </div>

      {(user.name || user.admissionNo) && (
        <div className="dc-inline" style={{ justifyContent: "space-between" }}>
          <span style={{ fontWeight: 500 }}>{user.name || "—"}</span>
          <span className="dc-num dc-muted">{user.admissionNo || ""}</span>
        </div>
      )}

      {error && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <label className="dc-field" htmlFor="studentClass">
          <span className="dc-field-label">Class</span>
          <select
            id="studentClass"
            className="dc-select"
            value={studentClass}
            onChange={(e) => setStudentClass(e.target.value)}
            disabled={classesLoading}
          >
            <option value="">{classesLoading ? "Loading classes…" : "Select class"}</option>
            {classOptions.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          {classesError && <span className="dc-field-hint" data-tone="danger">Couldn't load the class list. Refresh the page to try again.</span>}
          {!classesLoading && !classesError && classOptions.length === 0 && (
            <span className="dc-field-hint">No classes have been set up yet. Contact your administrator.</span>
          )}
        </label>

        <label className="dc-field" htmlFor="gender">
          <span className="dc-field-label">Gender</span>
          <select id="gender" className="dc-select" value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Select gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        </label>

        <label className="dc-field" htmlFor="email">
          <span className="dc-field-label">Email</span>
          <input id="email" type="email" className="dc-input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>

        <label className="dc-field" htmlFor="phone">
          <span className="dc-field-label">Phone number</span>
          <input id="phone" type="tel" className="dc-input" placeholder="07XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </label>

        <label className="dc-field" htmlFor="assessmentNumber" style={{ gridColumn: "1 / -1" }}>
          <span className="dc-field-label">Assessment number</span>
          <input id="assessmentNumber" type="text" className="dc-input" value={assessmentNumber} onChange={(e) => setAssessmentNumber(e.target.value)} />
        </label>

        <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
          <Button type="submit" variant="primary" className="dc-btn-lg" Icon={UserCheck} loading={loading} disabled={loading}>
            {loading ? "Saving…" : "Save and continue"}
          </Button>
          <Button type="button" variant="ghost" Icon={LogOut} onClick={logout} style={{ alignSelf: "center" }}>
            Log out instead
          </Button>
        </div>
      </form>
    </AuthScreen>
  );
}
