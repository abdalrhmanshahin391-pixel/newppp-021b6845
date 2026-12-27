import { describe, expect, test } from 'bun:test'
import { Route } from '../../routes/lovable/email/transactional/preview.ts'

const handler = Route.options.server.handlers.POST

describe('transactional email preview authorization', () => {
  test('rejects callers without the server credential', async () => {
    const original = process.env.LOVABLE_API_KEY
    process.env.LOVABLE_API_KEY = 'local-preview-test-only'
    try {
      const response = await handler({
        request: new Request('http://localhost/lovable/email/transactional/preview', { method: 'POST' }),
      })
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ error: 'Unauthorized' })
    } finally {
      if (original === undefined) delete process.env.LOVABLE_API_KEY
      else process.env.LOVABLE_API_KEY = original
    }
  })

  test('permits the authorized preview caller', async () => {
    const original = process.env.LOVABLE_API_KEY
    process.env.LOVABLE_API_KEY = 'local-preview-test-only'
    try {
      const response = await handler({
        request: new Request('http://localhost/lovable/email/transactional/preview', {
          method: 'POST', headers: { Authorization: 'Bearer local-preview-test-only' },
        }),
      })
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ templates: [] })
    } finally {
      if (original === undefined) delete process.env.LOVABLE_API_KEY
      else process.env.LOVABLE_API_KEY = original
    }
  })
})