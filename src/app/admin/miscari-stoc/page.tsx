import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { MiscariStocClient } from "./ui";

export const metadata = {
  title: "Mișcări stoc – ShopTruck Admin",
};

export default async function MiscariStocPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/miscari-stoc");
  if (!hasAnyRole(user, ["admin", "warehouse", "warehouse_op"])) redirect("/admin");

  return <MiscariStocClient />;
}
