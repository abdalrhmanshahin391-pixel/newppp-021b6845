import * as React from 'react'

import { Text } from '@react-email/components'

import { text } from './brand'
import { AccountEmail } from './layout'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({ siteName, confirmationUrl }: InviteEmailProps) => (
  <AccountEmail
    preview={`You've been invited to join ${siteName}`}
    heading={`You've been invited to ${siteName}`}
    action={{ label: 'Accept invitation', url: confirmationUrl }}
    note="If you weren't expecting this invitation, you can safely ignore this email."
  >
    <Text style={text} className="u-text">
      You&apos;ve been invited to create an account on {siteName}. Accept the invitation to
      set up your account and start learning.
    </Text>
  </AccountEmail>
)

export default InviteEmail
