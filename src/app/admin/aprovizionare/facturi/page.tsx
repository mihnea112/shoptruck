import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { FacturiFurnizorClient } from "./ui";

export const metadata = {
  title: "Facturi furnizor – ShopTruck Admin",
};

export default async function FacturiFurnizorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/aprovizionare/facturi");
  if (!hasAnyRole(user, ["admin", "warehouse"])) redirect("/admin");

  return <FacturiFurnizorClient />;
}
