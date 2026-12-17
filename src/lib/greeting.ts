/** The English hello at the top of the account menu: their first name, else their username. */
export function helloFor(
  fullName: string | null | undefined,
  username: string | null | undefined,
  email: string | null | undefined,
) {
  const first = fullName?.trim().split(/\s+/)[0];
  const who = first || username?.trim() || email?.split("@")[0] || "";
  return who ? `Hi, ${who}!` : "Hi there!";
}
