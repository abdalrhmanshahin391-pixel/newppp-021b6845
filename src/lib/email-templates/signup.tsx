import * as React from 'react'

import { Text } from '@react-email/components'

import { strong, text } from './brand'
import { AccountEmail } from './layout'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ siteName, recipient, confirmationUrl }: SignupEmailProps) => (
  <AccountEmail
    preview={`Confirm your email address to finish creating your ${siteName} account`}
    heading="Confirm your email address"
    action={{ label: 'Confirm email address', url: confirmationUrl }}
    note={`If you didn't create a ${siteName} account, you can safely ignore this email.`}
  >
    <Text style={text} className="u-text">
      Welcome to {siteName}. Please confirm that{' '}
      <span style={strong} className="u-ink">
        {recipient}
      </span>{' '}
      is your email address to finish creating your account.
    </Text>
  </AccountEmail>
)

export default SignupEmail
