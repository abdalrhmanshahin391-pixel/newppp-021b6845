# The robot check (Cloudflare Turnstile)

Sign-in, sign-up, «send the verification email again», and both password-reset requests (the
signed-out page and Settings) send a Turnstile token with their request. Most people see nothing;
Cloudflare shows a box to tap only when it is unsure.

## Who decides

The account service does, not the page. Lovable's switch (More → Users → Settings → Advanced →
CAPTCHA) makes it ask Cloudflare about every token. Until it is on, tokens are ignored and bots are
not stopped. Once it is on, every covered request without a good token is refused with
`captcha_failed`.

Not covered, and not affected: Google sign-in, staying signed in, opening an email link, and saving
a new password. The admin's «send a reset link» runs on the server with the service role, which the
account service lets through (`verifyCaptcha` in supabase/auth); try it once after switching on.

## Switching it on, in this order

1. Create the widget in Cloudflare: Turnstile → Add widget, hostname `uzywa.com` (it covers `www`),
   mode Managed.
2. Put the **Site Key** in `src/lib/robot-check-key.ts`. It is public. The **Secret Key** never goes
   in the code, a chat or an issue.
3. Merge and publish. Check that `/login` still signs in.
4. Only then: Lovable → More → Users → Settings → Advanced → CAPTCHA. Turn it on, choose Cloudflare
   Turnstile, paste the Secret Key, save.
5. Try sign-in, sign-up and a password reset on www.uzywa.com, and the admin's reset link.

The switch must come last. With it on and the old site still published, nobody can sign in with an
email. Lovable's editor preview is not in the widget's hostnames, so after step 4 email sign-in works
there only if that address is added in Cloudflare too.

## Undoing it

Turn the same switch off. Email sign-in works again at once, with no publish. To change the keys, do
steps 2 and 3 with the new Site Key while the switch is off, then step 4 with the new Secret Key.

## When the check cannot run

An ad blocker, a VPN or a bad connection can stop Cloudflare's script. The form is then sent with no
token: with the switch off it works, and with it on the page says the check did not work and the same
button tries again.

## Checks

`node scripts/check-auth-look.mjs` walks every form with a stand-in for Cloudflare.
`ROBOT=real node scripts/check-auth-look.mjs` walks them with Cloudflare's script and its published
test keys.
