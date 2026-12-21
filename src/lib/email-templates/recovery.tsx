import * as React from 'react'

import { Button, Text } from '@react-email/components'

import { button, text } from './brand'
import { BrandedEmail, FallbackLink } from './layout'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <BrandedEmail
    preview={`Reset your ${siteName} password`}
    heading="Reset your password"
    footerNote="This link expires soon. If you didn't ask for a reset, ignore this email and your password stays the same."
  >
    <Text style={text}>
      We got a request to reset the password for your {siteName} account. Choose a new one
      with the button below.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Set a new password
    </Button>
    <FallbackLink url={confirmationUrl} />
  </BrandedEmail>
)

export default RecoveryEmail
