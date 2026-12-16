import { redirect } from "next/navigation";
import { getSessionUser, hasAnyRole } from "@/lib/auth/server";
import { BlogAdmin } from "./ui";

export const metadata = {
  title: "Blog – ShopTruck Admin",
};

export default async function BlogAdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/blog");
  if (!hasAnyRole(user, ["admin", "marketing"])) redirect("/admin");

  return <BlogAdmin />;
}
