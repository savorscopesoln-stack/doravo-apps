import React, { useState } from "react";
import { ShoppingBag, Store, PenSquare } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, ConfirmProvider, Tabs } from "../../components/dashboard/DashboardKit";
import MarketShop from "../../components/market/MarketShop";
import ContributorStudio from "../../components/market/ContributorStudio";

/* /teacher/marketplace (update 33): "School library" = browse, use what the school bought, ask the office to buy;
   "Sell your papers" = the contributor studio (apply, write / import, submit for review, earnings). */
export default function TeacherMarketplace() {
  const [part, setPart] = useState(() => (typeof window !== "undefined" && window.location.hash === "#sell" ? "sell" : "shop"));
  const go = (k) => { setPart(k); try { window.history.replaceState(null, "", k === "sell" ? "#sell" : window.location.pathname); } catch { /* ignore */ } };
  return (
    <ConfirmProvider>
      <Screen>
        <PageHeader title="Marketplace" Icon={ShoppingBag}
          desc="Use papers your school has bought, or sell the papers you set to schools across Kenya and earn from every sale." />
        <div data-guide="market-parts" style={{ marginBottom: 14 }}>
          <Tabs value={part} onChange={go} tabs={[{ key: "shop", label: "School library & shop", Icon: Store }, { key: "sell", label: "Sell your papers", Icon: PenSquare }]} />
        </div>
        {part === "shop" ? <MarketShop api={API} isTeacher /> : <ContributorStudio api={API} kind="teacher" />}
      </Screen>
    </ConfirmProvider>
  );
}
