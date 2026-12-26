import * as React from 'react'
import { createAuthEmailHandler } from '@lovable.dev/email-js'
import { createFileRoute } from '@tanstack/react-router'
import { SignupEmail } from '@/lib/email-templates/signup'
import { InviteEmail } from '@/lib/email-templates/invite'
import { MagicLinkEmail } from '@/lib/email-templates/magic-link'
import { RecoveryEmail } from '@/lib/email-templates/recovery'
import { EmailChangeEmail } from '@/lib/email-templates/email-change'
import { ReauthenticationEmail } from '@/lib/email-templates/reauthentication'
import { SITE_DOMAIN, SITE_NAME, SITE_URL } from '@/lib/site'
import { lovableEmailEnv } from '@/lib/email-templates/email-env.server'

// Configuration. The name and the links in every email come from the site config.
// SENDER_DOMAIN must be exactly the domain set up and Active under More > Emails in Lovable
// (Lovable suggests the notify subdomain). With "Show as sent from @domain" turned on there,
// the From line can use the site's own domain.
const SENDER_DOMAIN = `notify.${SITE_DOMAIN}`
const FROM_DOMAIN = SITE_DOMAIN

// The SDK handler owns verification, dispatch, and retry semantics; this file
// owns only the email decisions: subjects, templates, and per-type props.
const createHandler = (apiKey: string, sendUrl: string | undefined) => createAuthEmailHandler({
  apiKey,
  from: `${SITE_NAME} <noreply@${FROM_DOMAIN}>`,
  senderDomain: SENDER_DOMAIN,
  sendUrl,
  emails: {
    signup: {
      subject: 'Verify your email for Uzywa',
      render: (data) =>
        React.createElement(SignupEmail, {
          siteName: SITE_NAME,
          siteUrl: SITE_URL,
          recipient: data.email,
          confirmationUrl: data.url,
        }),
    },
    invite: {
      subject: "You're invited to Uzywa",
      render: (data) =>
        React.createElement(InviteEmail, {
          siteName: SITE_NAME,
          siteUrl: SITE_URL,
          confirmationUrl: data.url,
        }),
    },
    magiclink: {
      subject: 'Your Uzywa sign-in link',
      render: (data) =>
        React.createElement(MagicLinkEmail, {
          siteName: SITE_NAME,
          confirmationUrl: data.url,
        }),
    },
    recovery: {
      subject: 'Reset your Uzywa password',
      render: (data) =>
        React.createElement(RecoveryEmail, {
          siteName: SITE_NAME,
          confirmationUrl: data.url,
        }),
    },
    email_change: {
      subject: 'Confirm your new email for Uzywa',
      render: (data) =>
        React.createElement(EmailChangeEmail, {
          siteName: SITE_NAME,
          oldEmail: data.old_email ?? '',
          email: data.email,
          newEmail: data.new_email ?? '',
          confirmationUrl: data.url,
        }),
    },
    reauthentication: {
      subject: 'Your Uzywa verification code',
      render: (data) =>
        React.createElement(ReauthenticationEmail, { token: data.token ?? '' }),
    },
  },
})

// Built once per key: a handler is never cached without a key, and a changed key rebuilds it.
let cached: { key: string; handler: ReturnType<typeof createHandler> } | null = null

export const Route = createFileRoute("/lovable/email/auth/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { apiKey, sendUrl } = await lovableEmailEnv()
        if (!apiKey) {
          return new Response('Email sending is not configured', { status: 503 })
        }
        const key = `${apiKey}\n${sendUrl ?? ''}`
        if (cached?.key !== key) cached = { key, handler: createHandler(apiKey, sendUrl) }
        return cached.handler(request)
      },
    },
  },
})
