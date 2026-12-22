import ResetClient from "./ResetClient";

export const metadata = { title: "Parolă nouă – ShopTruck" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const raw = (await searchParams)?.token_hash;
  const tokenHash = typeof raw === "string" ? raw : "";
  return <ResetClient tokenHash={tokenHash} />;
}
