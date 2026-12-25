"use client";

import Link from "@/components/Link";
import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, t } from "@/lib/i18n";

export default function NotFound() {
  const { locale: raw } = useParams<{ locale?: string }>();
  const locale = raw && isLocale(raw) ? raw : DEFAULT_LOCALE;
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl font-bold">{t(locale).notFound}</h1>
      <Link href={`/${locale}`} className="mt-4 inline-block font-semibold text-red-700 hover:underline">
        {t(locale).backHome}
      </Link>
    </div>
  );
}
