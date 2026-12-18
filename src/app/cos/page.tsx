import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";
import { getSessionUser } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import CartClient from "./CartClient";

export default async function CartPage() {
  // Check if user is authenticated
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=/cos`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <MainHeader />

      <main className="flex-1 w-full">
        {/* BREADCRUMBS */}
        <section className="border-b border-slate-200 bg-white/80 w-full">
          <div className="w-full px-4 sm:px-6 lg:px-8 py-3 sm:py-4 text-sm text-slate-600">
            <nav className="flex flex-wrap items-center gap-1 text-xs">
              <Link href="/" className="hover:text-slate-800 transition">
                Acasă
              </Link>
              <span>/</span>
              <span className="text-slate-700">Coșul meu</span>
            </nav>
          </div>
        </section>

        <PageHeader title="Coșul meu" subtitle="Verifică produsele înainte de plată" />

        {/* CONTENT */}
        <section className="border-b border-slate-200 bg-white w-full">
          <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 md:py-10">
            <div className="w-full">


              {/* Cart Client Component */}
              <CartClient />
            </div>
          </div>
        </section>
      </main>

      <MainFooter />
    </div>
  );
}
