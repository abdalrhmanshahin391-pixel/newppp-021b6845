import * as React from 'react'

import { Text } from '@react-email/components'

import { SUPPORT_EMAIL } from '@/lib/site'

import { strong, text } from './brand'
import { AccountEmail } from './layout'

interface EmailChangeEmailProps {
  siteName: string
  // oldEmail is the user's current address (HookData.OldEmail). For the
  // NEW-recipient half of a secure email_change fanout, `email` equals the
  // recipient (NEW), so the "from" line must render oldEmail to read
  // "from OLD to NEW" instead of "from NEW to NEW".
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({
  siteName,
  oldEmail,
  email,
  newEmail,
  confirmationUrl,
}: EmailChangeEmailProps) => (
  <AccountEmail
    preview={`Confirm your new email address for ${siteName}`}
    heading="Confirm your new email address"
    action={{ label: 'Confirm new email', url: confirmationUrl }}
    note={`If you didn't ask for this change, don't click the button and contact us at ${SUPPORT_EMAIL}.`}
  >
    <Text style={text} className="u-text">
      You asked to change the email address on your {siteName} account from{' '}
      <span style={strong} className="u-ink">
        {oldEmail || email}
      </span>{' '}
      to{' '}
      <span style={strong} className="u-ink">
        {newEmail}
      </span>
      .
    </Text>
  </AccountEmail>
)

export default EmailChangeEmail
