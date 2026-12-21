import * as React from 'react'

import { Button, Text } from '@react-email/components'

import { button, small, strong, text } from './brand'
import { BrandedEmail, FallbackLink } from './layout'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ siteName, recipient, confirmationUrl }: SignupEmailProps) => (
  <BrandedEmail
    preview={`Confirm your email to start learning with ${siteName}`}
    heading="Confirm your email"
    footerNote="If you didn't create an account, you can ignore this email."
  >
    <Text style={text}>
      Welcome to {siteName}. Confirm <span style={strong}>{recipient}</span> to activate your
      account and start learning.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Verify my email
    </Button>
    <FallbackLink url={confirmationUrl} />
    <Text style={small}>
      Can&apos;t find our emails next time? Check your spam folder and mark this one as
      &quot;Not spam&quot; so the next ones reach your inbox.
    </Text>
  </BrandedEmail>
)

export default SignupEmail
