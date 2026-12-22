import * as React from 'react'

import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components'

import { SITE_DOMAIN, SITE_NAME, SITE_URL, SUPPORT_EMAIL } from '@/lib/site'

import {
  brandName,
  card,
  container,
  content,
  footer,
  footerLink,
  footerText,
  h1,
  header,
  link,
  logo,
  main,
  mascot,
  small,
} from './brand'

// Images come from the live site's public folder: the app icon and the waving study partner.
export const LOGO_URL = `${SITE_URL}/favicon-512.png`
export const MASCOT_URL = `${SITE_URL}/brand-uzyra-wave.png`

interface BrandedEmailProps {
  preview: string
  heading: string
  /** The note at the bottom, such as "If you didn't ask for this, ignore this email." */
  footerNote: React.ReactNode
  children: React.ReactNode
}

/** The one frame every Uzywa account email uses: dark header, heading with the mascot, footer. */
export const BrandedEmail = ({ preview, heading, footerNote, children }: BrandedEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={card}>
          <Section style={header}>
            <Row>
              <Column style={{ width: '36px' }}>
                <Img src={LOGO_URL} width="36" height="36" alt={`${SITE_NAME} logo`} style={logo} />
              </Column>
              <Column>
                <Text style={brandName}>{SITE_NAME}</Text>
              </Column>
            </Row>
          </Section>
          <Section style={content}>
            <Row>
              <Column style={{ verticalAlign: 'bottom' }}>
                <Heading style={h1}>{heading}</Heading>
              </Column>
              <Column style={{ width: '72px', verticalAlign: 'bottom' }}>
                <Img src={MASCOT_URL} width="60" height="71" alt="" style={mascot} />
              </Column>
            </Row>
            {children}
          </Section>
          <Section style={footer}>
            <Text style={footerText}>
              {footerNote}
              <br />
              <Link href={SITE_URL} style={footerLink}>
                {SITE_DOMAIN}
              </Link>
              {' · '}
              <Link href={`mailto:${SUPPORT_EMAIL}`} style={{ ...footerLink, fontWeight: 400 }}>
                {SUPPORT_EMAIL}
              </Link>
            </Text>
          </Section>
        </Section>
      </Container>
    </Body>
  </Html>
)

/** The plain link under a button, for mail apps that block buttons. */
export const FallbackLink = ({ url }: { url: string }) => (
  <Text style={small}>
    Button not working? Open this link:
    <br />
    <Link href={url} style={link}>
      {url}
    </Link>
  </Text>
)
