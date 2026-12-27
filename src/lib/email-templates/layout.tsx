import * as React from 'react'

import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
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
  DARK_MODE_CSS,
  button,
  card,
  container,
  footer,
  footerLink,
  footerText,
  h1,
  header,
  link,
  linkBox,
  logo,
  main,
  note as noteStyle,
  rule,
  small,
  wordmark,
} from './brand'

// The app icon from the live site's public folder. The name next to it is text, so the
// header still reads "Uzywa" when a mail app blocks pictures.
export const LOGO_URL = `${SITE_URL}/favicon-512.png`
export const PRIVACY_URL = `${SITE_URL}/privacy-policy`

interface AccountEmailProps {
  preview: string
  heading: string
  /** The call to action. Left out for the code email. */
  action?: { label: string; url: string }
  /** One short line under the button: expiry, or what to do if this wasn't you. */
  note: React.ReactNode
  children: React.ReactNode
}

/** The one frame every Uzywa account email uses. */
export const AccountEmail = ({ preview, heading, action, note, children }: AccountEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <meta name="color-scheme" content="light dark" />
      <meta name="supported-color-schemes" content="light dark" />
      <style>{DARK_MODE_CSS}</style>
    </Head>
    <Preview>{preview}</Preview>
    <Body style={main} className="u-body">
      <Container style={container}>
        <Section style={header}>
          <Row>
            <Column style={{ width: '32px' }}>
              <Img src={LOGO_URL} width="32" height="32" alt="" style={logo} />
            </Column>
            <Column>
              <Text style={wordmark} className="u-ink">
                {SITE_NAME}
              </Text>
            </Column>
          </Row>
        </Section>

        <Section style={card} className="u-card">
          <Heading as="h1" style={h1} className="u-ink">
            {heading}
          </Heading>
          {children}
          {action ? (
            <Button style={button} href={action.url}>
              {action.label}
            </Button>
          ) : null}
          <Text style={noteStyle} className="u-muted">
            {note}
          </Text>
          {action ? (
            <>
              <Hr style={rule} className="u-rule" />
              <Text style={small} className="u-muted">
                If the button doesn&apos;t work, copy this link into your browser:
              </Text>
              <Text style={linkBox} className="u-box">
                <Link href={action.url} style={link} className="u-link">
                  {action.url}
                </Link>
              </Text>
            </>
          ) : null}
        </Section>

        <Section style={footer}>
          <Text style={footerText} className="u-muted">
            This is an automated message about your {SITE_NAME} account.
            <br />
            Questions? Write to{' '}
            <Link href={`mailto:${SUPPORT_EMAIL}`} style={footerLink} className="u-muted">
              {SUPPORT_EMAIL}
            </Link>
            .
            <br />
            <Link href={SITE_URL} style={footerLink} className="u-muted">
              {SITE_DOMAIN}
            </Link>
            {' · '}
            <Link href={PRIVACY_URL} style={footerLink} className="u-muted">
              Privacy policy
            </Link>
            {' · '}© {new Date().getFullYear()} {SITE_NAME}
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
)
