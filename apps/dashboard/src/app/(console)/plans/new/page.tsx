import type { Metadata } from "next";
import { PlanForm } from "@/components/plans/plan-form";

export const metadata: Metadata = { title: "New plan" };

export default async function NewPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ network?: string }>;
}) {
  const { network } = await searchParams;
  const initialNetwork = network === "near" ? "near" : network === "bnb" ? "bnb" : "solana";
  return (
    <PlanForm
      initialNetwork={initialNetwork}
      preselected={network === "near" || network === "solana" || network === "bnb"}
    />
  );
}
