import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";
import { getDefaultRoute } from "../permissions";
import { AlertTriangle, KeyRound, LogOut } from "lucide-react";
import { AuthScreen, PasswordField, Button } from "../components/dashboard/DashboardKit";
import { clearSignedInData } from "../utils/deviceKeep";

/* =========================================================
   FORCE PASSWORD CHANGE
   Shown when the logged-in account has mustChangePassword=true —
   either it's brand new, or an admin reset it to the default
   password. The person is stuck here (see App.jsx's ProtectedRoute
   and api.js's response interceptor) until they set their own
   password, then they're sent on to their normal dashboard.
========================================================= */
export default function ForcePasswordChange() {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  };

  const routes = {
    student: "/student",
    teacher: "/teacher",
    admin: "/dashboard",
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    if (newPassword === oldPassword) {
      setError("Choose a password different from your current one.");
      return;
    }

    try {
      setLoading(true);

      const res = await API.put("/auth/change-password", {
        oldPassword,
        newPassword,
      });

      // The response carries a freshly-minted token/user (the old
      // token still had mustChangePassword baked in) — swap both in
      // so ProtectedRoute and every future request see the update.
      const { token, user: freshUser } = res.data || {};
      if (token) localStorage.setItem("token", token);

      const user = freshUser || { ...getUser(), mustChangePassword: false };
      localStorage.setItem("user", JSON.stringify(user));

      if (user.profileIncomplete) {
        navigate("/complete-profile", { replace: true });
        return;
      }

      const role = (user.role || "").toLowerCase();
      navigate(routes[role] || getDefaultRoute(user), { replace: true });

    } catch (err) {
      console.log("FORCE PASSWORD CHANGE ERROR:", err);
      setError(err.response?.data?.message || "Could not update password. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearSignedInData(); // keeps the device's exam-mode schedule and offline key (utils/deviceKeep.js)
    navigate("/login", { replace: true });
  };

  return (
    <AuthScreen statement="Set your own password to finish signing in.">
      <div>
        <h1 className="dc-auth-title">Set a new password</h1>
        <p className="dc-auth-desc">
          Your account is using a temporary password. Choose a new one before you continue.
        </p>
      </div>

      {error && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <PasswordField
          id="oldPassword"
          label="Current (temporary) password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          autoComplete="current-password"
        />
        <PasswordField
          id="newPassword"
          label="New password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          hint="At least 6 characters, different from the temporary one."
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
        />

        <Button type="submit" variant="primary" className="dc-btn-lg" Icon={KeyRound} loading={loading} disabled={loading} style={{ marginTop: 4 }}>
          {loading ? "Updating…" : "Update password and continue"}
        </Button>
        <Button type="button" variant="ghost" Icon={LogOut} onClick={logout} style={{ alignSelf: "center" }}>
          Log out instead
        </Button>
      </form>
    </AuthScreen>
  );
}
