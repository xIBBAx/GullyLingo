import { replyLanguage } from '../src/lesson.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { languages } from '../src/languages.js'
import { lesson, getLesson, sampleAnswer, settings, speeds } from '../src/lesson.js'
import { SCENES, SCENE_IDS, getScene, getSceneRows } from '../src/scenes.js'
import { analyzeWavBuffer } from '../src/waveform.js'

// The entire test run is local. A developer's paid credentials are never loaded.
process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
for (const k of Object.keys(process.env)) if (k.startsWith('SARVAM_') && k !== 'SARVAM_ENV_FILE') delete process.env[k]
delete process.env.PUBLIC_ORIGIN

const { createServer, pageWithOrigin } = await import('../server/index.mjs')
const {
  parseGrade, phrase, judge, ready, listen, dictate,
  summarizePrism, cosineSimilarity, extractMenuItems,
  PRODUCT_CATALOG, decideIntent, translateHint, transliterateLine,
  detectLanguageScript, culturalNote, semanticSimilarity, agentTurn, createDubJob, coworkPlan
} = await import('../server/sarvam.mjs')

// === ORIGINAL 27 BASELINE TESTS (PRESERVED INTACT) ===
test('three turns, exactly one correct phrase in each practice-mode pair', () => {
  assert.equal(lesson.length, 3)
  for (const [i, row] of lesson.entries()) {
    assert.equal(row.helps.filter(text => sampleAnswer(i, text)?.pass).length, 1)
    assert.equal(sampleAnswer(i, row.model).pass, true)
    assert.equal(sampleAnswer(i, '  ' + row.phonetic.toUpperCase() + '  ').pass, true)
    assert.equal(sampleAnswer(i, 'something else'), null)
  }
})

test('same words in both deliveries, with distinct pace and pitch', () => {
  for (const [i, row] of lesson.entries()) {
    for (const speed of speeds) {
      const [slow, fast] = settings.map(m => phrase(i, 'line', m, speed))
      assert.equal(slow.text, row.line)
      assert.equal(fast.text, slow.text)
      assert.ok(slow.pace < fast.pace)
      assert.notEqual(slow.pitch, fast.pitch)
    }
  }
})

test('a client cannot supply arbitrary speech, models or rates', () => {
  for (const req of [[3, 'line', 'clear', 1], [0, 'other', 'street', 1], [0, 'line', 'other', 1], [0, 'line', 'clear', 99]]) {
    assert.throws(() => phrase(...req), { status: 400 })
  }
})

test('coach returns only a boolean and clean short coaching', () => {
  assert.deepEqual(parseGrade(JSON.stringify({ pass: false, feedback: 'One tea, please.', ignored: true })), { pass: false, feedback: 'One tea, please.', style: 'live' })
  for (const value of ['wrong', null, '{}', '{"pass":"false","feedback":"ok"}', '{"pass":true,"feedback":"<b>Hello</b>"}', '{"pass":false,"feedback":"https://example.com"}']) assert.throws(() => parseGrade(value))
})

test('free text stays ungraded when the live coach is missing', async () => {
  assert.equal(ready, false)
  assert.equal((await judge(0, lesson[0].phonetic)).style, 'example')
  await assert.rejects(judge(0, 'This is a free reply'), { status: 503 })
  await assert.rejects(judge(0, 'x'.repeat(201)), { status: 400 })
  await assert.rejects(judge(-1, 'hello'), { status: 400 })
})

test('audio is bounded and a supported nonempty recording is required', async () => {
  for (const [size, mime] of [[0, 'audio/wav'], [95, 'text/plain'], [1000001, 'audio/webm'], [100, 'constructor']]) await assert.rejects(listen(Buffer.alloc(size), mime), { status: 400 })
})

test('a confirmed host sets the canonical URL and absolute share image', () => {
  const page = readFileSync('index.html', 'utf8')
  assert.match(page, /Ibrahim Sultan/)
  assert.equal(pageWithOrigin(page), page)
  assert.throws(() => pageWithOrigin(page, 'http://example.org/'))
  const html = pageWithOrigin(page, 'https://example.org/')
  assert.ok(html.includes('content="https://example.org/share.png"'))
  assert.ok(html.includes('rel="canonical" href="https://example.org/"'))
})

test('loopback server isolates private files and validates requests', async t => {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (route, body, headers = {}) => fetch(base + '/api/' + route, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-gullylingo': '1', ...headers } })
  await t.test('status has no configuration values', async () => {
    assert.deepEqual(await (await fetch(base + '/api/status')).json(), { ready: false })
  })
  await t.test('only application assets are published', async () => {
    for (const file of ['.private/.env.local', '.env', '.git/config', 'server/index.mjs', 'package.json']) {
      assert.equal((await fetch(base + '/' + file)).status, 404)
    }
  })
  await t.test('external origins and missing app headers are rejected', async () => {
    assert.equal((await post('grade', {}, { origin: 'https://example.org' })).status, 403)
    assert.equal((await post('grade', {}, { 'x-gullylingo': '' })).status, 403)
  })
  await t.test('tap route works with no key, speech stays disabled', async () => {
    const res = await post('grade', { step: 0, text: lesson[0].phonetic })
    assert.ok((await res.json()).pass)
    assert.equal((await post('say', { step: 0, part: 'line', speed: 1, mode: 'street' })).status, 503)
  })
  await t.test('rejects oversized or unsupported inputs', async () => {
    assert.equal((await post('grade', { text: 'a'.repeat(3100) })).status, 413)
    assert.equal((await post('grade', {}, { 'content-type': 'text/plain' })).status, 415)
  })
})

test('the local benchmark distinguishes file length from signal span', async () => {
  const { duration } = await import('../server/benchmark.mjs')
  const wave = Buffer.alloc(44 + 1600)
  wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(8000, 24); wave.writeUInt16LE(16, 34); wave.write('data', 36)
  wave.writeUInt32LE(1600, 40)
  for (let n = 80; n < 640; n++) wave.writeInt16LE(n % 2 ? 2000 : -2000, 44 + n * 2)
  assert.deepEqual(duration(wave), { rateHz: 8000, clipMs: 100, spanMs: 70 })
  assert.throws(() => duration(wave.subarray(0, 100)))
  assert.throws(() => duration(Buffer.from('not a wave')))
})

const guides = JSON.parse(readFileSync('src/guides.json', 'utf8'))
test('ten languages, each with three distinct turns and six independent hints', async t => {
  assert.equal(Object.keys(languages).length, 10)
  assert.equal(guides.en.length, 6)
  for (const [code, [name]] of Object.entries(languages)) {
    await t.test(name, async () => {
      const rows = getLesson(code)
      assert.equal(rows.length, 3)
      assert.equal(new Set(guides[code]).size, 6)
      assert.ok(guides[code].every(v => v.trim() && v.length <= 175 && !/[<>]/.test(v)))
      for (const [i, row] of rows.entries()) {
        const results = row.helps.map(s => sampleAnswer(i, s, code)?.pass)
        assert.deepEqual(results, i === 1 ? [false, true] : [true, false])
        assert.equal((await judge(i, row.model, code)).pass, true)
        assert.equal(sampleAnswer(i, row.phonetic.toUpperCase(), code).pass, true)
        assert.equal(sampleAnswer(i, 'this is not a phrase', code), null)
        for (const [part, mode] of [['line', 'clear'], ['line', 'street'], ['model', 'clear'], ['response', 'street']]) {
          const body = phrase(i, part, mode, 1, code)
          assert.equal(body.language_code, code + '-IN')
          assert.equal(body.text, row[part])
          assert.ok(row[part].trim())
          if (code !== 'hi') assert.notEqual(row[part], lesson[i][part])
        }
      }
    })
  }
})

test('invalid lesson selectors never select a different language or reach the provider', async () => {
  for (const code of ['constructor', 'toString', 'en', '/', 'hi-IN', '', null, ['mr']]) {
    assert.throws(() => phrase(0, 'line', 'clear', 1, code), { status: 400 })
    await assert.rejects(judge(0, 'one tea', code), { status: 400 })
  }
})

test('all precomputed transcriptions are tied to the scripted example and a short cue', () => {
  const data = JSON.parse(readFileSync('src/examples.json', 'utf8'))
  assert.deepEqual(Object.keys(data), Object.keys(languages))
  for (const rows of Object.values(data)) {
    assert.equal(rows.length, 3)
    for (const { heard, cue, accepted } of rows) {
      assert.equal(accepted, true)
      assert.ok(heard.trim() && cue.trim())
      assert.doesNotMatch(heard + cue, /[<>]|https?:/i)
    }
  }
})

// === NEW V2.0 TESTS: 3 SCENES, 10 SARVAM PRODUCTS, WAVEFORM LAB & SECURITY ===
test('all three scenes support all ten Indian languages with valid turns, traps and vocabularies', () => {
  assert.deepEqual(SCENE_IDS, ['chai', 'auto', 'pharmacy'])
  for (const sId of SCENE_IDS) {
    const meta = getScene(sId)
    assert.ok(meta.vocabulary.length >= 3)
    for (const v of meta.vocabulary) assert.ok(typeof v.word === 'string' && v.word.length > 0)
    for (const code of Object.keys(languages)) {
      const rows = getSceneRows(sId, code)
      assert.equal(rows.length, 3)
      for (const [i, row] of rows.entries()) {
        assert.ok(row.line.trim() && row.latin.trim() && row.model.trim() && row.phonetic.trim() && row.response.trim())
        const results = row.helps.map(s => sampleAnswer(i, s, code, sId)?.pass)
        assert.deepEqual(results, i === 1 ? [false, true] : [true, false])
        assert.equal(sampleAnswer(i, row.model, code, sId)?.pass, true)
        const p = phrase(i, 'line', 'street', 1, code, sId)
        assert.equal(p.text, row.line)
        assert.equal(p.language_code, code + '-IN')
      }
    }
  }
})

test('Sarvam Prism summarizer flags mismatches and low-confidence repairs', () => {
  const good = summarizePrism({
    intent: { choice: 'cutting_chai', confidence: 0.96, probabilities: { cutting_chai: 0.97, coffee_mistake: 0.01 } },
    politeness: { score: 3.5, legend: { '3': 'polite', '4': 'warm_local' } },
    understood: { noul: 0.95 }
  }, 'cutting_chai')
  assert.equal(good.matched, true)
  assert.equal(good.needsRepair, false)
  assert.equal(good.politenessScore, 4.5)

  const wrong = summarizePrism({
    intent: { choice: 'coffee_mistake', confidence: 0.93, probabilities: { cutting_chai: 0.03, coffee_mistake: 0.93 } },
    politeness: { score: 2.0, legend: { '2': 'neutral' } },
    understood: { noul: 0.72 }
  }, 'cutting_chai')
  assert.equal(wrong.matched, false)
  assert.equal(wrong.needsRepair, true)

  const uncertain = summarizePrism({
    intent: { choice: 'cutting_chai', confidence: 0.61, probabilities: { cutting_chai: 0.61 } },
    politeness: { score: 2.0, legend: { '2': 'neutral' } },
    understood: { noul: 0.5 }
  }, 'cutting_chai')
  assert.equal(uncertain.needsRepair, true)
})

test('Token Factory cosine similarity computes exact unit vector alignment', () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1)
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0)
  assert.equal(cosineSimilarity([3, 4], [6, 8]), 1)
  assert.throws(() => cosineSimilarity([1], [1, 2]), { status: 400 })
})

test('Document AI menu extractor handles both plain layout blocks and HTML tables', () => {
  const plain = extractMenuItems([
    { text: 'MOHAN CHAI TAPRI' },
    { text: 'Cutting Chai Rs 10' },
    { text: 'Bun Maska ₹25' }
  ])
  assert.equal(plain.title, 'MOHAN CHAI TAPRI')
  assert.equal(plain.items.length, 2)
  assert.equal(plain.items[0].price, 10)
  assert.equal(plain.items[1].price, 25)

  const table = extractMenuItems([
    { text: '<table><tr><td colspan="2">MEERA MEDICALS</td></tr><tr><td>Paracetamol 500mg</td><td>Rs 32</td></tr><tr><td>ORS Pack</td><td>Rs 22</td></tr></table>' }
  ])
  assert.equal(table.title, 'MEERA MEDICALS')
  assert.equal(table.items.length, 2)
  assert.equal(table.items[0].name, 'Paracetamol 500mg')
  assert.equal(table.items[0].price, 32)
  assert.equal(table.items[1].price, 22)
})

test('WAV waveform analyzer measures total duration, active span, and padding accurately', () => {
  const buf = new ArrayBuffer(44 + 1600)
  const view = new DataView(buf)
  const writeStr = (off, s) => [...s].forEach((c, i) => view.setUint8(off + i, c.charCodeAt(0)))
  writeStr(0, 'RIFF'); view.setUint32(4, 44 + 1600 - 8, true); writeStr(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true); view.setUint16(34, 16, true); writeStr(36, 'data')
  view.setUint32(40, 1600, true)
  for (let n = 80; n < 640; n++) view.setInt16(44 + n * 2, n % 2 ? 2400 : -2400, true)
  const a = analyzeWavBuffer(buf)
  assert.equal(a.rateHz, 8000)
  assert.equal(a.clipMs, 100)
  assert.equal(a.spanMs, 70)
  assert.equal(a.paddingMs, 30)
  assert.equal(a.peaks.length, 64)
})

test('server exposes 11-product capabilities catalog and validates new API routes', async t => {
  assert.equal(PRODUCT_CATALOG.length, 11)
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (route, body) => fetch(base + '/api/' + route, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-gullylingo': '1' }
  })

  const cap = await (await fetch(base + '/api/capabilities')).json()
  assert.equal(cap.ready, false)
  assert.equal(cap.productCount, 11)
  assert.equal(cap.products.length, 11)

  // Validation before hitting provider (400 on bad input, 503 when ready=false on valid input)
  assert.equal((await post('decide', { step: 0, text: 'ok', lang: 'xx', scene: 'chai' })).status, 400)
  assert.equal((await post('decide', { step: 0, text: 'ok', lang: 'hi', scene: 'invalid' })).status, 400)
  assert.equal((await post('decide', { step: 0, text: 'ek cutting', lang: 'hi', scene: 'chai' })).status, 503)
  assert.equal((await post('translate', { text: 'hello', target: 'hi', source: 'en' })).status, 503)
  assert.equal((await post('transliterate', { text: 'नमस्ते', source: 'hi', target: 'en' })).status, 503)
  assert.equal((await post('detect-language', { text: 'नमस्ते' })).status, 503)
  assert.equal((await post('culture', { step: 0, lang: 'kn', scene: 'auto' })).status, 503)
  assert.equal((await post('similarity', { utterance: 'chai', expected: 'tea' })).status, 503)
  assert.equal((await post('agent-turn', { scene: 'auto', lang: 'kn', history: [], utterance: 'meter haaki' })).status, 503)
  assert.equal((await post('dub', { source: 'hi', targets: ['ta'] })).status, 503)
  assert.equal((await post('cowork-plan', { city: 'Bengaluru', lang: 'kn', goal: 'Negotiate auto meter' })).status, 503)

  await assert.rejects(dictate(Buffer.alloc(0), 'audio/wav', 'hi', 'chai'), { status: 400 })
  await assert.rejects(dictate(Buffer.alloc(100), 'audio/wav', 'hi', 'chai', 'badmode'), { status: 400 })
  await assert.rejects(createDubJob('hi', []), { status: 400 })
  await assert.rejects(decideIntent(0, '', 'hi', 'chai'), { status: 400 })
  await assert.rejects(translateHint('', 'hi', 'en'), { status: 400 })
  await assert.rejects(transliterateLine('', 'hi', 'en'), { status: 400 })
  await assert.rejects(detectLanguageScript(''), { status: 400 })
  await assert.rejects(culturalNote(9, 'hi', 'chai'), { status: 400 })
  await assert.rejects(semanticSimilarity('', 'tea'), { status: 400 })
  await assert.rejects(agentTurn('chai', 'hi', [], ''), { status: 400 })
  await assert.rejects(coworkPlan({ city: 'Bengaluru', lang: 'xx', goal: 'meter' }), { status: 400 })
})

test('verified static diagnostics and scanned cards contain all 10 languages and zero secret leaks', () => {
  const diagRaw = readFileSync('src/diagnostics.json', 'utf8')
  const scanRaw = readFileSync('src/scanned-cards.json', 'utf8')
  assert.doesNotMatch(diagRaw + scanRaw, /\bsk_[A-Za-z0-9_-]{16,}|https?:\/\//i)
  const diag = JSON.parse(diagRaw)
  assert.deepEqual(Object.keys(diag.languages), Object.keys(languages))
  assert.equal(diag.languages.gu.saarasScriptMismatch, true)
  assert.equal(diag.languages.gu.dictateScript, 'Gujr')
  assert.equal(diag.paceExperiment.runs.length, 3)
  assert.equal(Object.keys(diag.agentDemos).length, 3)
  const cards = JSON.parse(scanRaw)
  assert.equal(cards.length, 3)
  for (const c of cards) assert.ok(c.items.length >= 5)
})

// === NEW V2.5 TESTS: FIELD STUDY, LIVE API RESOLVER & CUSTOM VOICE VALIDATION ===
test('empirical 44-clip Beta Field Study covers all 10 languages, 2x3 prosody sweep, and zero NDA leaks', () => {
  const raw = readFileSync('src/field-study.json', 'utf8')
  assert.doesNotMatch(raw, /\bsk_[A-Za-z0-9_-]{16,}|https?:\/\//i)
  const study = JSON.parse(raw)
  assert.equal(study.pairs.length, 10)
  assert.equal(study.prosodySweep.length, 4)
  assert.equal(study.summary.totalClipsEvaluated, 44)
  assert.ok(study.reproducibleIssues.length >= 4)
  for (const sw of study.prosodySweep) assert.equal(sw.runs.length, 6)
})

test('API base resolver restricts ?api overrides strictly to workers.dev or loopback', async () => {
  const { resolveApiBase } = await import('../src/api.js')
  assert.equal(resolveApiBase('development', '?api=https://evil.example'), '')
  assert.equal(resolveApiBase('pages', '?api=https://evil.example'), 'https://gullylingo-api.ibrahim-sultan.workers.dev')
  assert.equal(resolveApiBase('pages', '?api=https://gullylingo-api.ibrahim-sultan.workers.dev'), 'https://gullylingo-api.ibrahim-sultan.workers.dev')
  assert.equal(resolveApiBase('pages', '?api=http://127.0.0.1:4173'), 'http://127.0.0.1:4173')
})

test('local server validates new v2.5 /api/say-custom and /api/live-turn routes safely', async t => {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (route, body) => fetch(base + '/api/' + route, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-gullylingo': '1' }
  })
  // ready is false in test env -> returns 503 on valid payload, 400 on bad scene/lang/step on live-turn
  assert.equal((await post('say-custom', { text: 'Bhaiya ek cutting chai', lang: 'hi', mode: 'street' })).status, 503)
  const ltBad = await fetch(base + '/api/live-turn?scene=bad&lang=hi&step=0', {
    method: 'POST',
    headers: { 'content-type': 'audio/wav', 'x-gullylingo': '1' },
    body: Buffer.alloc(64)
  })
  assert.equal(ltBad.status, 400)
})

// === NEW DAY 2 TESTS: POCKET SURVIVAL PACKS & OFFLINE PWA MANIFEST ===
test('Pocket retains the original cities and covers every spoken language with 12 WAVs each', async () => {
  const { POCKET_CITIES, getPocketPack, pocketCityForLanguage } = await import('../src/pocket-packs.js')
  const expectedCities = ['bengaluru', 'mumbai', 'chennai', 'hyderabad', 'kolkata', 'ahmedabad',
    'pune', 'kochi', 'amritsar', 'bhubaneswar']
  assert.deepEqual(POCKET_CITIES.map(c => c.id), expectedCities)
  assert.deepEqual(POCKET_CITIES.map(c => c.lang).sort(), Object.keys(languages).sort())
  assert.equal(pocketCityForLanguage('mr'), 'pune')
  assert.equal(pocketCityForLanguage('hi'), 'mumbai')
  assert.equal(pocketCityForLanguage('od'), 'bhubaneswar')
  assert.equal(pocketCityForLanguage('en'), null)
  for (const id of expectedCities) {
    const pack = getPocketPack(id)
    assert.equal(pocketCityForLanguage(pack.lang), id)
    assert.equal(pack.phrases.length, 6)
    assert.equal(pack.clipUrls.length, 12)
    if (['mr', 'ml', 'pa', 'od'].includes(pack.lang)) {
      assert.deepEqual(pack.phrases.map(p => [p.scene, p.step]), [
        ['chai', 0], ['chai', 1], ['chai', 2], ['auto', 1], ['pharmacy', 0], ['pharmacy', 2]
      ])
      assert.doesNotMatch(pack.phrases.map(p => p.vendorLatin).join(' '), /Indiranagar|road/i)
      assert.doesNotMatch(pack.fareTip, /₹|\d/)
    }
    for (const u of pack.clipUrls) {
      assert.match(u, /^\.\/voices\/[\w-]+\.wav$/)
    }
  }
})

test('PWA manifest and smart Service Worker avoid pre-caching all 39 MB of WAV clips', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons.length >= 2)
  assert.ok(manifest.shortcuts.some(s => s.url.includes('scene=pocket')))
  const sw = readFileSync('public/sw.js', 'utf8')
  assert.match(sw, /gullylingo-shell-/)
  assert.match(sw, /__SHELL_VERSION__/)
  assert.match(sw, /gullylingo-pocket-v1/)
  assert.doesNotMatch(sw, /auto-kn-0-line-street\.wav/)
})

test('Prism never invents confidence, politeness or comprehension for an incomplete result', () => {
  assert.throws(() => summarizePrism({}, 'meter'))
  for (const value of [null, undefined, -1, 8, '0.92', NaN]) {
    const sparse = summarizePrism({
      intent: { choice: 'meter', confidence: value },
      politeness: { score: value },
      understood: { noul: value }
    }, 'meter')
    assert.equal(sparse.needsRepair, true)
    assert.equal(sparse.confidence, undefined)
    assert.equal(sparse.politenessScore, undefined)
    assert.equal(sparse.politenessLabel, undefined)
    assert.equal(sparse.understoodProb, undefined)
  }
  const zero = summarizePrism({
    intent: { choice: 'meter', confidence: 0 }, politeness: { score: 0 }, understood: { noul: 0 }
  }, 'meter')
  assert.equal(zero.confidence, 0)
  assert.equal(zero.politenessScore, 1)
  assert.equal(zero.understoodProb, 0)
})

test('a valid meaning does not imply that the learner spoke the model phrase', () => {
  for (const [i, line] of ['एक कटिंग', 'चीनी कम', 'कितने हुए'].entries()) {
    const result = sampleAnswer(i, line, 'ta', 'chai')
    assert.equal(result.pass, true)
    assert.equal(result.style, 'meaning')
    assert.match(result.feedback, /Tamil example/)
    assert.equal(replyLanguage(line, 'ta', true), 'und-Deva')
  }
  assert.equal(sampleAnswer(0, 'meter please', 'kn', 'auto').style, 'meaning')
  assert.equal(sampleAnswer(0, 'paracetamol', 'te', 'pharmacy').style, 'meaning')
  assert.equal(replyLanguage('ஒரு டீ', 'hi'), 'ta')
  assert.equal(replyLanguage('ಎಷ್ಟು', 'hi'), 'kn')
  assert.equal(replyLanguage('Gote cha', 'od'), 'or-Latn')
  assert.equal(replyLanguage('One small tea', 'ta', true), 'und-Latn')
})
