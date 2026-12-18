import { PageHeader } from "@/components/layout/PageHeader";
import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";
import CheckoutClient from "./CheckoutClient";

export const metadata = {
  title: "Finalizare comandă · ShopTruck",
};

export default function CheckoutPage() {
  return (
    <>
      <MainHeader />
      <PageHeader title="Finalizare comandă" />
      <main className="w-full px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <CheckoutClient />
      </main>
      <MainFooter />
    </>
  );
}
