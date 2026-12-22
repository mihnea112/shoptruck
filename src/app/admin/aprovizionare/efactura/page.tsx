import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { EfacturaPrimiteClient } from "./ui";

export const metadata = {
  title: "e-Facturi primite – ShopTruck Admin",
};

export default async function EfacturaPrimitePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/aprovizionare/efactura");
  if (!hasAnyRole(user, ["admin", "warehouse"])) redirect("/admin");

  return <EfacturaPrimiteClient isAdmin={hasAnyRole(user, ["admin"])} />;
}
