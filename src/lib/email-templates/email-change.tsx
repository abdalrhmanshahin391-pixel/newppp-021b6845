import * as React from 'react'

import { Button, Text } from '@react-email/components'

import { button, strong, text } from './brand'
import { BrandedEmail, FallbackLink } from './layout'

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
  <BrandedEmail
    preview={`Confirm your new email address for ${siteName}`}
    heading="Confirm your new email"
    footerNote="If you didn't ask for this change, ignore this email and your address stays the same."
  >
    <Text style={text}>
      You asked to change the email on your {siteName} account from{' '}
      <span style={strong}>{oldEmail || email}</span> to{' '}
      <span style={strong}>{newEmail}</span>.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Confirm change
    </Button>
    <FallbackLink url={confirmationUrl} />
  </BrandedEmail>
)

export default EmailChangeEmail
