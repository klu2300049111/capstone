import { notFound } from "next/navigation";
import { SmartStockApp } from "@/components/SmartStockApp";

const sections = new Set([
  "monitoring",
  "racks",
  "inventory",
  "analytics",
  "sales",
  "forecasting",
  "alerts",
  "restocking",
  "sensors",
  "reports",
  "settings",
]);

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.has(section)) notFound();
  return <SmartStockApp section={section} />;
}
