import * as React from 'react'

import { Text } from '@react-email/components'

import { codeBox, text } from './brand'
import { AccountEmail } from './layout'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <AccountEmail
    preview={`Your verification code is ${token}`}
    heading="Your verification code"
    note="This code expires soon. Never share it with anyone, including people who say they work for us."
  >
    <Text style={text} className="u-text">
      Enter this code to confirm it&apos;s you:
    </Text>
    <Text style={codeBox} className="u-box u-ink">
      {token}
    </Text>
  </AccountEmail>
)

export default ReauthenticationEmail
