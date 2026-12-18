import { MainHeader } from "@/components/layout/MainHeader";
import { MainFooter } from "@/components/layout/MainFooter";
import { PageHeader } from "@/components/layout/PageHeader";
import { ContactForm } from "./ContactForm";

export const metadata = { title: "Contact · ShopTruck" };

const rows = [
  { label: "Telefon", value: "0256 244 136", href: "tel:0256244136" },
  { label: "Email", value: "office@autotruck.ro", href: "mailto:office@autotruck.ro" },
  { label: "Adresă", value: "Str. Miresei nr. 12A, Timișoara, Timiș" },
  { label: "Firma", value: "SC AUTO-TRUCK SRL · CIF RO14084923 · J35/838/2001" },
];

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <MainHeader />
      <PageHeader title="Contact" subtitle="Nu știi codul piesei? Trimite-ne seria de șasiu și o identificăm noi" />
      <main className="w-full flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ContactForm />
        <dl>
          {rows.map((r) => (
            <div key={r.label} className="border-t border-slate-300 py-5">
              <dt className="text-sm text-slate-700">{r.label}</dt>
              <dd className="mt-1 text-lg font-semibold">
                {r.href ? (
                  <a href={r.href} className="inline-flex min-h-11 items-center underline decoration-[#feab1f] decoration-2 underline-offset-4">{r.value}</a>
                ) : (
                  r.value
                )}
              </dd>
            </div>
          ))}
        </dl>
        </div>
      </main>
      <MainFooter />
    </div>
  );
}
