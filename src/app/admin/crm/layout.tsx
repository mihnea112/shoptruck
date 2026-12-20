import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { CrmTabs } from "./shared";

export const metadata = { title: "CRM – ShopTruck Admin" };

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/crm");
  if (!hasAnyRole(user, ["admin", "sales", "sales_rep"])) redirect("/admin");

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <CrmTabs />
      {children}
    </div>
  );
}
