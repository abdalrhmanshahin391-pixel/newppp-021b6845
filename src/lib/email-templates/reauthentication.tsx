import * as React from 'react'

import { Text } from '@react-email/components'

import { SITE_NAME } from '@/lib/site'

import { codeBox, text } from './brand'
import { BrandedEmail } from './layout'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <BrandedEmail
    preview={`Your ${SITE_NAME} verification code`}
    heading="Your verification code"
    footerNote="This code expires soon. If you didn't ask for it, ignore this email."
  >
    <Text style={text}>Enter this code to confirm it&apos;s you:</Text>
    <Text style={codeBox}>{token}</Text>
  </BrandedEmail>
)

export default ReauthenticationEmail
