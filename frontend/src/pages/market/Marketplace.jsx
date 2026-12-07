import React from "react";
import { ShoppingBag } from "lucide-react";
import API from "../../api";
import { Screen, PageHeader, ConfirmProvider } from "../../components/dashboard/DashboardKit";
import MarketShop from "../../components/market/MarketShop";

/* /marketplace (update 33, page key "Marketplace"): the school office browses the Doravo Contributors Marketplace,
   buys exams / assignments / question sets with M-Pesa, and manages the school's library, orders and teacher requests. */
export default function Marketplace() {
  return (
    <ConfirmProvider>
      <Screen>
        <PageHeader title="Marketplace" Icon={ShoppingBag}
          desc="Exam papers, assignments and question sets with marking schemes, written by verified Kenyan teachers and checked by Doravo." />
        <MarketShop api={API} canBuy />
      </Screen>
    </ConfirmProvider>
  );
}
