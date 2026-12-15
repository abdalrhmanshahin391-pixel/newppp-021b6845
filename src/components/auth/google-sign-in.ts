/**
 * Google sign-in for Uzywa, in one place. Both the sign-in and the sign-up page start it here.
 *
 * Lovable Cloud runs the Google handshake: the page goes to `/~oauth/initiate` on the site's own
 * domain, Google asks the person to pick an account, and `/~oauth/callback` brings them back to the
 * site signed in. Which Google app (and so which name and logo) the window shows is set in Lovable
 * Cloud's Google settings, not here. Inside the Lovable editor preview the same call opens a popup
 * instead and hands the session straight back.
 */
import { lovable } from "@/integrations/lovable";
import {
  forgetTrip,
  googleProblemFrom,
  rememberTrip,
  safeNext,
  type GoogleProblem,
} from "./google-return";

export {
  finishGoogleReturn,
  googleErrorInAddress,
  googleProblemFrom,
  leaveGoogleProblem,
  pendingGoogleReturn,
  safeNext,
  takeGoogleProblem,
  type GoogleProblem,
} from "./google-return";

export type GoogleStart =
  | { status: "redirected" }
  | { status: "signed-in"; next: string }
  | { status: "failed"; problem: GoogleProblem };

/** Starts «Continue with Google». `next` is where to go once signed in. */
export async function startGoogleSignIn(next?: string | null): Promise<GoogleStart> {
  const destination = safeNext(next);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { status: "failed", problem: "offline" };
  }
  rememberTrip(destination);
  try {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
      // Always show Google's account picker, so a shared computer never signs in the wrong person.
      extraParams: { prompt: "select_account" },
    });
    if (result.error) throw result.error;
    if (result.redirected) return { status: "redirected" };
    forgetTrip();
    return { status: "signed-in", next: destination };
  } catch (error) {
    forgetTrip();
    return { status: "failed", problem: googleProblemFrom(error) };
  }
}
