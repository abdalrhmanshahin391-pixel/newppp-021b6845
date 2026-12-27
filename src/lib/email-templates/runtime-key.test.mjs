// On the live Workers host LOVABLE_API_KEY can be only in the Cloudflare bindings, not in
// process.env. These check that the email routes still find it there.
import { describe, expect, test } from 'bun:test'
import { withServerRuntimeBindings } from '../config.server.ts'
import { lovableEmailEnv } from './email-env.server.ts'
import { Route as authPreview } from '../../routes/lovable/email/auth/preview.ts'
import { Route as transactionalPreview } from '../../routes/lovable/email/transactional/preview.ts'
import { Route as authWebhook } from '../../routes/lovable/email/auth/webhook.ts'

const KEY = 'bindings-only-test-key'

async function withoutProcessKey(fn) {
  const saved = { key: process.env.LOVABLE_API_KEY, url: process.env.LOVABLE_SEND_URL }
  delete process.env.LOVABLE_API_KEY
  delete process.env.LOVABLE_SEND_URL
  try {
    return await fn()
  } finally {
    if (saved.key !== undefined) process.env.LOVABLE_API_KEY = saved.key
    if (saved.url !== undefined) process.env.LOVABLE_SEND_URL = saved.url
  }
}

const post = (path, headers = {}) =>
  new Request(`http://localhost${path}`, { method: 'POST', headers, body: '{}' })

describe('email routes read the key from the runtime bindings', () => {
  test('lovableEmailEnv finds a bindings-only key and send address', async () => {
    await withoutProcessKey(() =>
      withServerRuntimeBindings({ LOVABLE_API_KEY: ` ${KEY} `, LOVABLE_SEND_URL: 'https://send.example.test' }, async () => {
        expect(await lovableEmailEnv()).toEqual({ apiKey: KEY, sendUrl: 'https://send.example.test' })
      }),
    )
  })

  test('auth preview answers 401 without a credential, 200 with it', async () => {
    const handler = authPreview.options.server.handlers.POST
    await withoutProcessKey(() =>
      withServerRuntimeBindings({ LOVABLE_API_KEY: KEY }, async () => {
        expect((await handler({ request: post('/lovable/email/auth/preview') })).status).toBe(401)
        const ok = await handler({
          request: new Request('http://localhost/lovable/email/auth/preview', {
            method: 'POST',
            headers: { Authorization: `Bearer ${KEY}` },
            body: JSON.stringify({ type: 'signup' }),
          }),
        })
        expect(ok.status).toBe(200)
        expect(await ok.text()).toContain('Uzywa')
      }),
    )
  })

  test('transactional preview answers 401 without a credential', async () => {
    const handler = transactionalPreview.options.server.handlers.POST
    await withoutProcessKey(() =>
      withServerRuntimeBindings({ LOVABLE_API_KEY: KEY }, async () => {
        expect((await handler({ request: post('/lovable/email/transactional/preview') })).status).toBe(401)
      }),
    )
  })

  test('auth webhook no longer says "not configured" when the key is only in the bindings', async () => {
    const handler = authWebhook.options.server.handlers.POST
    await withoutProcessKey(async () => {
      // No key anywhere: still 503, and nothing is cached.
      await withServerRuntimeBindings({}, async () => {
        expect((await handler({ request: post('/lovable/email/auth/webhook') })).status).toBe(503)
      })
      // Bindings-only key: the SDK handler runs and refuses the unsigned call itself.
      await withServerRuntimeBindings({ LOVABLE_API_KEY: KEY }, async () => {
        const res = await handler({ request: post('/lovable/email/auth/webhook') })
        expect(res.status).not.toBe(503)
        expect(res.status).toBeGreaterThanOrEqual(400)
        expect(res.status).toBeLessThan(500)
      })
    })
  })
})
