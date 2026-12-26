// Sarvam Voice Agents (Samvaad) Tests API, for the local publisher only.
// https://docs.sarvam.ai/api-reference/tests/overview
// Simulations use credits. No telephony, webhooks or browser credentials.
export function checkIds(ids) {
  if (!ids.every(id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id))) {
    throw Error('Missing or invalid Voice Agents workspace or test reference.')
  }
}

export function samvaadTests({ apiKey, orgId, workspaceId }, request = fetch) {
  if (!apiKey || /\s/.test(apiKey)) throw Error('Set the Voice Agents key in the local environment.')
  checkIds([orgId, workspaceId])
  const root = 'https://apps.sarvam.ai/api/evals/v1/' + orgId + '/' + workspaceId + '/test-suites'
  async function send(path, payload) {
    const options = {
      method: payload ? 'POST' : 'GET',
      headers: { 'X-API-Key': apiKey, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    }
    if (payload) {
      options.body = JSON.stringify(payload)
      options.headers['Content-Type'] = 'application/json'
    }
    let response
    try {
      response = await request(root + path, options)
    } catch {
      throw Error('Could not reach the Voice Agents Tests API.')
    }
    if (response.status === 429) {
      const hint = Number(response.headers.get('Retry-After'))
      const seconds = Number.isFinite(hint) && hint > 0 ? hint : 60
      const resource = path.endsWith('/runs') ? 'runs' : path.includes('/test-cases/') ? 'result' : 'suite'
      const error = Error('Voice Agents ' + options.method + ' ' + resource + ' rate limit. Wait ' + seconds + ' seconds before trying again.')
      error.retryAfter = seconds
      throw error
    }
    if (!response.ok) throw Error('Voice Agents returned HTTP ' + response.status + '.')
    try { return await response.json() } catch { throw Error('Invalid Voice Agents result format.') }
  }
  return {
    get(path) {
      checkIds(path.split('/'))
      return send('/' + path)
    },
    async hasSuite(name) {
      const list = await send('?limit=100')
      if (!Array.isArray(list.items) || list.total !== list.items.length) throw Error('Incomplete suite list.')
      return list.items.some(suite => suite.name === name)
    },
    createSuite(body) {
      return send('', body)
    },
    runSuite(suiteId, body) {
      checkIds([suiteId])
      return send('/' + suiteId + '/runs', body)
    }
  }
}
