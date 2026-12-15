import { useRouterState } from "@tanstack/react-router";
import { getPaddleEnvironment } from "@/lib/paddle";

/**
 * While payments run in test mode, says so on the checkout pages, where it matters to the buyer.
 * The rest of the public site stays as a visitor (or a payment provider's reviewer) should see it.
 */
export function PaymentTestModeBanner() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (getPaddleEnvironment() !== "sandbox") return null;
  if (!pathname.startsWith("/checkout")) return null;
  return (
    <div className="w-full bg-amber-100 border-b border-amber-300 px-4 py-2 text-center text-xs text-amber-900">
      Test mode: payments on this page do not charge real cards yet.
    </div>
  );
}
