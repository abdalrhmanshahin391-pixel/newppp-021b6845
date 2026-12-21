import * as React from 'react'

import { Button, Text } from '@react-email/components'

import { button, text } from './brand'
import { BrandedEmail, FallbackLink } from './layout'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({ siteName, confirmationUrl }: MagicLinkEmailProps) => (
  <BrandedEmail
    preview={`Your sign-in link for ${siteName}`}
    heading={`Sign in to ${siteName}`}
    footerNote="If you didn't ask to sign in, you can ignore this email."
  >
    <Text style={text}>
      Use the button below to sign in. The link works once and expires soon.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Sign in
    </Button>
    <FallbackLink url={confirmationUrl} />
  </BrandedEmail>
)

export default MagicLinkEmail
