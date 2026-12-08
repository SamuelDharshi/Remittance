// Embeddable widget (PRD §11.2):  <iframe src="/widget?corridor=usdmxn&deliveredAmount=9000&tenor=14&partnerRef=order-1">
import type { Metadata } from "next";
import { Widget } from "@/components/Widget";

export const metadata: Metadata = { title: "Widget", robots: { index: false } };

export default async function WidgetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ref = one("partnerRef");
  return <Widget corridor={one("corridor")} amount={Number(one("deliveredAmount")) || undefined} tenor={Number(one("tenor")) || 14} partnerRef={/^[\w.:-]{1,64}$/.test(ref) ? ref : null} />;
}
