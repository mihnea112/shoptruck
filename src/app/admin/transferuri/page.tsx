import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { TransferuriClient } from "./ui";

export const metadata = {
  title: "Transferuri – ShopTruck Admin",
};

export default async function TransferuriPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/transferuri");
  if (!hasAnyRole(user, ["admin", "warehouse", "warehouse_op"])) redirect("/admin");

  return <TransferuriClient />;
}
