import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BnbCheckoutCard } from "@/components/checkout/bnb-checkout-card";
import { CheckoutLoadingSkeleton } from "@/components/checkout/checkout-shell";
import { tryCreateBnbReader } from "@/lib/bnb/config";
import { formatUsdc } from "@/lib/chain/derive";

export const metadata: Metadata = { title: "BNB Confidential Checkout" };

export default function BnbCheckoutPage({ params }: PageProps<"/checkout/bnb/[planId]">) {
  return (
    <Suspense fallback={<CheckoutLoadingSkeleton chainLabel="BNB TESTNET · ZAMA FHE" />}>
      <BnbCheckoutContent params={params} />
    </Suspense>
  );
}

async function BnbCheckoutContent({ params }: { params: PageProps<"/checkout/bnb/[planId]">["params"] }) {
  const { planId } = await params;
  const reader = tryCreateBnbReader();
  const plan = reader ? await reader.getPlan(planId).catch(() => null) : null;
  if (!plan) notFound();

  return (
    <BnbCheckoutCard
      planId={plan.planId}
      merchant={plan.merchant}
      tokenAddress={plan.token}
      name={plan.name || plan.planId}
      priceUsdc={formatUsdc(plan.amount)}
      intervalSeconds={Number(plan.intervalSeconds)}
      active={plan.active}
    />
  );
}
