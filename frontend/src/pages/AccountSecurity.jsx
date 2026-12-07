import React from "react";
import { UserCog } from "lucide-react";
import { Screen, PageHeader } from "../components/dashboard/DashboardKit";
import PasskeyCard from "../components/PasskeyCard";
import ProfilePhotoCard from "../components/ProfilePhotoCard";

/* /profile for admin / sub-admin / module-admin accounts (the sidebar profile
   card links here). Students and teachers have their own profile pages, which
   embed the same PasskeyCard.
   Was: a hand-styled page capped at 640px with its own Back button (UI_RULES §2/§3 —
   the global NavBar already has Back + Home). Now the same dashboard shell as every page. */
const ROLE_LABEL = { admin: "Administrator", module_admin: "Module administrator", sub_admin: "Sub-admin", sub_admin_2: "Sub-admin" };

export default function AccountSecurity() {
  let user = {};
  try { user = JSON.parse(localStorage.getItem("user") || "{}"); } catch { /* ignore */ }
  const role = ROLE_LABEL[String(user.role || "").toLowerCase()] || user.role || "";
  return (
    <Screen>
      <PageHeader
        title="My account"
        Icon={UserCog}
        desc={[user.username, role].filter(Boolean).join(" · ")}
      />
      <ProfilePhotoCard name={user.name || user.username} />
      <PasskeyCard />
    </Screen>
  );
}
