// Renders the six account emails (sign-up, invite, sign-in link, password reset, email change,
// verification code) to output/auth-emails/*.html with sample data, and checks each one:
// the Uzywa name, logo, privacy link and dark-mode styles are there, the old name is not, the link or code reaches the email,
// and the From line uses the site's own domain. Run with Bun (it resolves the @/ imports).
// scripts/check-auth-emails.mjs then takes pictures of the files.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import * as React from 'react'
import { render } from '@react-email/render'

import { SignupEmail } from '@/lib/email-templates/signup'
import { InviteEmail } from '@/lib/email-templates/invite'
import { MagicLinkEmail } from '@/lib/email-templates/magic-link'
import { RecoveryEmail } from '@/lib/email-templates/recovery'
import { EmailChangeEmail } from '@/lib/email-templates/email-change'
import { ReauthenticationEmail } from '@/lib/email-templates/reauthentication'
import { LOGO_URL, PRIVACY_URL } from '@/lib/email-templates/layout'
import { SITE_DOMAIN, SITE_NAME, SITE_URL, SUPPORT_EMAIL } from '@/lib/site'

const out = 'output/auth-emails'
await mkdir(out, { recursive: true })

const url = `${SITE_URL}/auth/v1/verify?token=sample-token-123&type=signup&redirect_to=${SITE_URL}/`
const emails: Record<string, { el: React.ReactElement; mustSay: string[] }> = {
  signup: {
    el: React.createElement(SignupEmail, { siteName: SITE_NAME, siteUrl: SITE_URL, recipient: 'learner@example.test', confirmationUrl: url }),
    mustSay: ['Confirm your email address', 'learner@example.test', 'Confirm email address', url],
  },
  invite: {
    el: React.createElement(InviteEmail, { siteName: SITE_NAME, siteUrl: SITE_URL, confirmationUrl: url }),
    mustSay: ['invited', 'Accept invitation', url],
  },
  magiclink: {
    el: React.createElement(MagicLinkEmail, { siteName: SITE_NAME, confirmationUrl: url }),
    mustSay: [`Sign in to ${SITE_NAME}`, url],
  },
  recovery: {
    el: React.createElement(RecoveryEmail, { siteName: SITE_NAME, confirmationUrl: url }),
    mustSay: ['Reset your password', 'Reset password', url],
  },
  email_change: {
    el: React.createElement(EmailChangeEmail, { siteName: SITE_NAME, oldEmail: 'old@example.test', email: 'new@example.test', newEmail: 'new@example.test', confirmationUrl: url }),
    mustSay: ['old@example.test', 'new@example.test', 'Confirm new email', url],
  },
  reauthentication: {
    el: React.createElement(ReauthenticationEmail, { token: '482915' }),
    mustSay: ['482915', 'verification code'],
  },
}

const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"')

for (const [type, { el, mustSay }] of Object.entries(emails)) {
  const html = await render(el)
  const plain = unescape(html)
  assert.ok(plain.includes(SITE_NAME), `${type}: says ${SITE_NAME}`)
  assert.ok(!/rita\s*-?jet/i.test(plain), `${type}: no old name`)
  assert.ok(plain.includes(LOGO_URL) && plain.includes(PRIVACY_URL), `${type}: logo and privacy link`)
  assert.ok(plain.includes('prefers-color-scheme: dark'), `${type}: dark mode styles`)
  assert.ok(plain.includes(SUPPORT_EMAIL) && plain.includes(SITE_DOMAIN), `${type}: footer`)
  for (const s of mustSay) assert.ok(plain.includes(s), `${type}: says ${s}`)
  await writeFile(`${out}/${type}.html`, html)
  console.log(`ok ${type} (${html.length} bytes)`)
}

// The sender: must be the site's own domain, never Lovable's shared sender or the old domain.
const hook = await readFile('src/routes/lovable/email/auth/webhook.ts', 'utf8')
assert.match(hook, /const SENDER_DOMAIN = `notify\.\$\{SITE_DOMAIN\}`/)
assert.match(hook, /const FROM_DOMAIN = SITE_DOMAIN/)
assert.match(hook, /from: `\$\{SITE_NAME\} <noreply@\$\{FROM_DOMAIN\}>`/)
console.log('ok sender')
