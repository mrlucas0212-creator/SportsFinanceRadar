import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SportPage, sportMetadata, sportParams } from "@/components/Sports";

export const revalidate = 300;
export const dynamicParams = false;
type Props = { params: Promise<{ locale: string; sport: string }> };

export const generateStaticParams = async () => (await sportParams("vi")).map((sport) => ({ locale: "vi", sport }));

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => sportMetadata("vi", (await params).sport);

export default async function Page({ params }: Props) {
  const { locale, sport } = await params;
  if (locale !== "vi") notFound();
  return <SportPage locale="vi" slug={sport} />;
}
