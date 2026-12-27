import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { diagnosticOrder, recordings } from '../src/diagnostics-evidence.js'
import { readLabPanel } from '../src/lab-panel.js'

test('Voice Lab opens the transcript for the selected practice language in every city', async t => {
  // Load the actual TSX tree without a browser, file watcher or listening port.
  const vite = await createServer({
    configFile: false, appType: 'custom', logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { VoiceLabPanel } = await vite.ssrLoadModule('/src/components/VoiceLabPanel.tsx')
  const render = url => renderToStaticMarkup(createElement(VoiceLabPanel, {
    defaultScene: 'chai', activeSubTab: 'prosody', hints: 'en',
    defaultLang: url.searchParams.get('speak'), panel: readLabPanel(url), isLive: false
  }))
  const url = new URL('https://example.org/GullyLingo/?scene=lab&speak=ta')
  const start = render(url)
  // Every tool is offered by name before anything has been answered.
  const tools = start.slice(start.indexOf('class="lab-tools"'))
  for (const label of ['Street practice', 'Time your reply', 'Test your ear', 'Dubbing', 'Transcripts', 'Beta report']) {
    assert.match(tools, new RegExp('<button[^>]*><strong>' + label + '</strong>'), label)
  }
  url.searchParams.set('panel', 'diagnostics')
  for (const { id, language } of recordings) {
    url.searchParams.set('speak', id)
    const html = render(url)
    const { question, row } = diagnosticOrder(id)
    // The saved clip on show is the one for the language being practised.
    assert.match(html, new RegExp('<button[^>]*data-value="' + id + '"[^>]*role="combobox"[^>]*><span>' + language + '</span>'), id)
    assert.ok(html.includes(question.title), id)
    assert.ok(html.includes(row.original), id)
  }
})
