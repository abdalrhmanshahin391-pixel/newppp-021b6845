import * as React from 'react'

import { Text } from '@react-email/components'

import { text } from './brand'
import { AccountEmail } from './layout'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <AccountEmail
    preview={`Reset your ${siteName} password`}
    heading="Reset your password"
    action={{ label: 'Reset password', url: confirmationUrl }}
    note="If you didn't ask to reset your password, you can ignore this email. Your password won't change."
  >
    <Text style={text} className="u-text">
      We received a request to reset the password for your {siteName} account. Click the
      button below to choose a new one. This link expires soon.
    </Text>
  </AccountEmail>
)

export default RecoveryEmail
