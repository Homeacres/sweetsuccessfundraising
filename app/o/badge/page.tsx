import { BadgeBuilder } from "@/components/BadgeBuilder";
import { BADGE_COPY } from "@/lib/badge/copy";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = {
  title: BADGE_COPY.pageTitle,
  robots: { index: false, follow: false },
};

export default function BadgeBuilderPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="page wrap badge-page">
      <h1>{BADGE_COPY.pageTitle}</h1>
      <p className="sub">{BADGE_COPY.intro}</p>
      <BadgeBuilder />
    </main>
  );
}
