import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/legacy-client";
import { notifyActualSignIn } from "@/lib/actual-signin";
import {
  finishGoogleReturn,
  googleErrorInAddress,
  googleProblemFrom,
  leaveGoogleProblem,
  pendingGoogleReturn,
} from "./google-sign-in";

/**
 * Finishes a trip to Google. Google sends people back to the home page; when the sign-in page
 * started that trip, this takes them on to where they were heading (the learning page by default)
 * once the account is really signed in. If they come back without an account (they cancelled, or
 * Google refused) they land on the sign-in page with a plain note saying so.
 */
export function AuthReturn() {
  const router = useRouter();
  useEffect(() => {
    const destination = pendingGoogleReturn();
    if (!destination) return;
    const addressError = googleErrorInAddress(window.location);
    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      finishGoogleReturn();
      if (data.user) {
        notifyActualSignIn();
        void router.navigate({ href: destination, replace: true });
        return;
      }
      if (addressError) {
        leaveGoogleProblem(googleProblemFrom(addressError));
        void router.navigate({
          href: `/login?next=${encodeURIComponent(destination)}`,
          replace: true,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);
  return null;
}
