import * as React from 'react'

import { Text } from '@react-email/components'

import { text } from './brand'
import { AccountEmail } from './layout'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({ siteName, confirmationUrl }: MagicLinkEmailProps) => (
  <AccountEmail
    preview={`Your sign-in link for ${siteName}`}
    heading={`Sign in to ${siteName}`}
    action={{ label: `Sign in to ${siteName}`, url: confirmationUrl }}
    note="If you didn't try to sign in, you can safely ignore this email."
  >
    <Text style={text} className="u-text">
      Click the button below to sign in. For your security, this link works only once and
      expires soon.
    </Text>
  </AccountEmail>
)

export default MagicLinkEmail
