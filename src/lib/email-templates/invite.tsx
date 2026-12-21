import * as React from 'react'

import { Button, Link, Text } from '@react-email/components'

import { button, link, text } from './brand'
import { BrandedEmail, FallbackLink } from './layout'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({ siteName, siteUrl, confirmationUrl }: InviteEmailProps) => (
  <BrandedEmail
    preview={`You've been invited to join ${siteName}`}
    heading="You're invited"
    footerNote="If you weren't expecting this invitation, you can ignore this email."
  >
    <Text style={text}>
      You&apos;ve been invited to join{' '}
      <Link href={siteUrl} style={link}>
        {siteName}
      </Link>
      . Accept the invitation to set up your account.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Accept invitation
    </Button>
    <FallbackLink url={confirmationUrl} />
  </BrandedEmail>
)

export default InviteEmail
