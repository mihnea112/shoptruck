import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { SetariClient } from "./ui";

export const metadata = {
  title: "Setări magazin – ShopTruck Admin",
};

export default async function SetariPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/setari");
  if (!hasAnyRole(user, ["admin"])) redirect("/admin");

  return <SetariClient />;
}
