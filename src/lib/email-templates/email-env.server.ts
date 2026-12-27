import { getServerRuntimeSecret } from '../config.server'

/**
 * Lovable's email key and send address, read at request time through the runtime helper
 * (process.env and the Cloudflare bindings). On the production Workers host a secret is not
 * always mirrored into process.env, so reading process.env alone made every email route answer
 * "not configured" on the live site. Server-only.
 */
export async function lovableEmailEnv(): Promise<{ apiKey: string; sendUrl: string | undefined }> {
  const apiKey = (await getServerRuntimeSecret('LOVABLE_API_KEY')).trim()
  const sendUrl = (await getServerRuntimeSecret('LOVABLE_SEND_URL')).trim()
  return { apiKey, sendUrl: sendUrl || undefined }
}
