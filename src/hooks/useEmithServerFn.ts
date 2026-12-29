import { useCallback, useContext } from "react";
import { QueryClientContext, type QueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { givenOnce, type GroqRequestStatus } from "@/lib/groq-requests";

/**
 * `useServerFn` for a server function that takes Emith requests (takeGroqRequestFor): when the call
 * ends, the learner's Emith counter (useGroqRequests) is read again at once, wherever it is shown,
 * so it always matches what was taken. The voice-time counter is not touched (it changes on reload).
 * A request turned away because the requests are used up, or a counter that has just fallen to a
 * fifth, shows a toast with a top-up button (emith-alerts.ts).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useEmithServerFn<T extends (...deps: Array<any>) => Promise<any>>(
  serverFn: T,
): (...args: Parameters<T>) => ReturnType<T> {
  const call = useServerFn(serverFn);
  // Read without requiring a provider: a page shown on its own (a preview, a check) still works,
  // it simply has no counter to refresh.
  const queryClient = useContext(QueryClientContext);
  return useCallback(
    (...args: Parameters<T>) => {
      const result = call(...args);
      void Promise.resolve(result)
        .then(
          (value) => value,
          (error) => error,
        )
        .then(async (outcome) => {
          const alerts = await import("@/lib/emith-alerts");
          // Every learner's key ("emith-requests", id); also one not shown right now.
          const counted = queryClient?.invalidateQueries({
            queryKey: ["emith-requests"],
            refetchType: "all",
          });
          if (alerts.isEmithUsedUp(outcome))
            alerts.alertEmithUsedUp(
              alerts.isFreeUsedUp(outcome) || givenOnce(latestStatus(queryClient)),
            );
          await counted;
          alerts.alertEmithLow(latestStatus(queryClient));
        })
        .catch(() => undefined);
      return result;
    },
    [call, queryClient],
  );
}

/** The learner's Emith counter as just read (the signed-in learner's key has the data). */
export function latestStatus(queryClient: QueryClient | undefined): GroqRequestStatus | undefined {
  return queryClient
    ?.getQueriesData<GroqRequestStatus>({ queryKey: ["emith-requests"] })
    .map(([, data]) => data)
    .find(Boolean);
}
