import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { cacheFile, checkedLine, guideRequest, reviewedSceneGuides, sceneGuidePrompts } from '../server/translate.mjs'
import { languages } from '../src/languages.js'
import { getSceneRows, SCENES } from '../src/scenes.js'

const scenes = sceneGuidePrompts()
const chai = JSON.parse(readFileSync('src/guides.json', 'utf8'))
const saved = JSON.parse(readFileSync('src/scene-guides.json', 'utf8'))
const review = JSON.parse(readFileSync('server/scene-guide-review.json', 'utf8'))
const codes = Object.keys(languages)
const scripts = {
  hi:'Devanagari', mr:'Devanagari', ta:'Tamil', kn:'Kannada', te:'Telugu',
  ml:'Malayalam', bn:'Bengali', gu:'Gujarati', pa:'Gurmukhi', od:'Oriya'
}

test('each new turn pairs the learner goal with the speaker meaning, without dosage instructions', () => {
  assert.deepEqual(Object.keys(scenes), ['auto', 'pharmacy'])
  for (const [scene, lines] of Object.entries(scenes)) {
    assert.equal(lines.length, 6)
    assert.ok(lines.every(line => checkedLine(line) === line && line.length <= 75))
    for (const [i, step] of SCENES[scene].stepsMeta.entries()) {
      const pair = lines.slice(i * 2, i * 2 + 2)
      if (scene === 'pharmacy' && i === 1) {
        assert.deepEqual(pair, [step.goal, step.meaning])
        assert.match(pair[0], /Repeat the timing.*confirmation/)
        assert.match(pair[1], /Meera asks.*after food.*clear/)
        assert.doesNotMatch(pair.join(' '), /tablet|twice|daily|dose|empty stomach|\d/i)
      } else {
        assert.deepEqual(pair, [step.goal, step.meaning])
      }
    }
  }
})

test('120 distinct prompt keys preserve language, price and turn boundaries', () => {
  const keys = new Set()
  for (const code of codes) {
    for (const prompt of Object.values(scenes).flat()) {
      const request = guideRequest(prompt, code)
      assert.equal(request.input, prompt)
      assert.equal(request.source_language_code, 'en-IN')
      assert.equal(request.target_language_code, code + '-IN')
      keys.add(cacheFile(request))
    }
  }
  assert.equal(keys.size, 120)
  for (const value of ['', undefined, 'x'.repeat(176), '<b>text</b>', 'https://example.invalid', 'a\nb']) {
    assert.throws(() => checkedLine(value), /Invalid translation/)
  }
})

function sandbox(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'gullylingo-guides-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  const offline = 'data:text/javascript,' + encodeURIComponent('globalThis.fetch = () => { throw Error("Unexpected network request") }')
  const run = (...flags) => execFileSync(process.execPath, ['--import', offline, resolve('server/translate.mjs'), ...flags], {
    cwd, encoding:'utf8', windowsHide:true,
    env:{SystemRoot:process.env.SystemRoot, SARVAM_ENV_FILE:'absent-guide-test.env'}
  })
  return {cwd, run}
}

test('scene dry runs are read-only and replaying the reviewed Chai cache makes no new requests', t => {
  const {cwd, run} = sandbox(t)
  assert.deepEqual(JSON.parse(run('--scenes', '--dry-run')), {source:scenes, hits:0, missing:120})
  assert.deepEqual(readdirSync(cwd), [])
  for (const dir of ['.private/guides', 'server', 'src']) mkdirSync(join(cwd, dir), {recursive:true})
  copyFileSync('server/guide-review.json', join(cwd, 'server/guide-review.json'))
  for (const lang of codes) {
    for (const [i, prompt] of chai.en.entries()) {
      writeFileSync(join(cwd, cacheFile(guideRequest(prompt, lang))), chai[lang][i])
    }
  }
  assert.deepEqual(JSON.parse(run('--dry-run')), {source:{chai:chai.en}, hits:60, missing:0})
  assert.match(run(), /0 new translations, 60 cache hits/)
  const saved = join(cwd, 'src/guides.json')
  assert.deepEqual(JSON.parse(readFileSync(saved, 'utf8')), chai)
  assert.equal(JSON.parse(run('--scenes', '--dry-run')).missing, 120)
  assert.deepEqual(JSON.parse(readFileSync(saved, 'utf8')), chai)
  assert.equal(existsSync(join(cwd, 'src/scene-guides.json')), false)
})

test('the offline generator restores every reviewed line without rewriting the cached translations', t => {
  const {cwd, run} = sandbox(t)
  for (const dir of ['.private/guides', 'server', 'src']) mkdirSync(join(cwd, dir), {recursive:true})
  copyFileSync('server/scene-guide-review.json', join(cwd, 'server/scene-guide-review.json'))
  const seeds = new Map()
  for (const [scene, prompts] of Object.entries(scenes)) {
    for (const code of codes) {
      for (const [i, prompt] of prompts.entries()) {
        // Force each edit to be applied. Use published text for untouched lines.
        const original = Object.hasOwn(review[scene]?.[code] ?? {}, i) ? 'unreviewed line ' + i : saved[scene][code][i]
        const file = join(cwd, cacheFile(guideRequest(prompt, code)))
        seeds.set(file, original)
        writeFileSync(file, original)
      }
    }
  }
  assert.equal(seeds.size, 120)
  assert.deepEqual(JSON.parse(run('--scenes', '--dry-run')), {source:scenes, hits:120, missing:0})
  assert.equal(existsSync(join(cwd, 'src/scene-guides.json')), false)
  assert.match(run('--scenes'), /0 new translations, 120 cache hits/)
  assert.equal(readFileSync(join(cwd, 'src/scene-guides.json'), 'utf8'), JSON.stringify(saved, null, 2) + '\n')
  for (const [file, original] of seeds) assert.equal(readFileSync(file, 'utf8'), original)
  assert.equal(existsSync(join(cwd, 'src/guides.json')), false)
})

test('review entries cannot edit English, add turns or insert markup', () => {
  for (const edits of [
    {unknown:{}}, {auto:{en:{0:'changed'}}}, {pharmacy:{invalid:{}}},
    {auto:{hi:{6:'extra'}}}, {auto:{hi:{length:'1'}}}, {auto:{hi:{0:'<b>text</b>'}}}
  ]) assert.throws(() => reviewedSceneGuides(saved, edits), /review|translation/)
})

test('published guides cover both scenes, ten unmixed scripts and all six lines per language', () => {
  assert.deepEqual(Object.keys(saved).sort(), Object.keys(scenes).sort())
  for (const [scene, prompts] of Object.entries(scenes)) {
    assert.deepEqual(saved[scene].en, prompts)
    assert.deepEqual(Object.keys(saved[scene]).sort(), ['en', ...codes].sort())
    for (const code of codes) {
      const lines = saved[scene][code]
      assert.equal(lines.length, 6)
      assert.equal(new Set(lines).size, 6)
      const script = '\\p{Script=' + scripts[code] + '}'
      const allowed = new RegExp('^[' + script + '\\p{P}\\p{Zs}0-9₹\\u200c\\u200d]+$', 'u')
      for (const [i, line] of lines.entries()) {
        assert.equal(checkedLine(line), line)
        assert.match(line, new RegExp(script, 'u'), [scene, code, i].join(' '))
        assert.match(line, allowed, [scene, code, i].join(' '))
      }
    }
  }
})

test('the driver asks for ₹20 extra on the meter and the learner stops at the metro', () => {
  // Meter, extra, metro station, drop off. Compare the fare and destination
  // with the spoken lesson in the same language as the selected guide.
  const terms = {
    hi:['मीटर', 'ज़्यादा', 'मेट्रो', 'छोड़'], mr:['मीटर', 'जास्त', 'मेट्रो', 'सोडू'],
    ta:['மீட்டர்', 'கூடுதலாக', 'மெட்ரோ', 'இறக்கி'], kn:['ಮೀಟರ್', 'ಹೆಚ್ಚು', 'ಮೆಟ್ರೋ', 'ಇಳಿಸ'],
    te:['మీటర్', 'ఎక్కువ', 'మెట్రో', 'దించ'], ml:['മീറ്റ', 'കൂടുതൽ', 'മെട്രോ', 'ഇറക്ക'],
    bn:['মিটার', 'বেশি', 'মেট্রো', 'নামিয়ে'], gu:['મીટર', 'વધારે', 'મેટ્રો', 'મૂકી'],
    pa:['ਮੀਟਰ', 'ਵੱਧ', 'ਮੈਟਰੋ', 'ਛੱਡ'], od:['ମିଟର', 'ଅଧିକ', 'ମେଟ୍ରୋ', 'ଛାଡ଼ି']
  }
  for (const code of codes) {
    const lines = saved.auto[code].map(s => s.normalize())
    const [meter, extra, metro, drop] = terms[code].map(s => s.normalize())
    const rows = getSceneRows('auto', code)
    assert.deepEqual(lines.map(line => line.match(/₹?\p{N}+/gu) ?? []), [['₹150'], ['₹150'], [], ['₹20'], [], ['100']], code)
    for (const text of [lines[0], lines[2], lines[3], rows[0].model, rows[1].line]) assert.ok(text.includes(meter), code)
    assert.ok(lines[3].split('₹20')[1].includes(extra), code)
    assert.ok(lines[4].includes(metro) && rows[2].model.includes(metro), code)
    assert.ok(lines[5].includes(drop) && lines[5].endsWith('?'), code)
  }
})

test('the pharmacy hint describes Meera’s comprehension question and omits the spoken frequency', () => {
  const terms = {
    hi:['मीरा', 'स्पष्ट', 'दो बार'], mr:['मीरा', 'स्पष्ट', 'दोनदा'],
    ta:['மீரா', 'புரிந்ததா', 'ரெண்டு வேளை'], kn:['ಮೀರಾ', 'ಸ್ಪಷ್ಟ', 'ಎರಡು ಸಲ'],
    te:['మీరా', 'అర్థమైందా', 'రెండుసార్లు'], ml:['മീര', 'മനസ്സിലായോ', 'രണ്ടു നേരം'],
    bn:['মীরা', 'স্পষ্ট', 'দুবার'], gu:['મીરા', 'સ્પષ્ટ', 'બે વાર'],
    pa:['ਮੀਰਾ', 'ਸਪਸ਼ਟ', 'ਦੋ ਵਾਰ'], od:['ମୀରା', 'ସ୍ପଷ୍ଟ', 'ଦୁଇଥର']
  }
  for (const code of codes) {
    const lines = saved.pharmacy[code].map(s => s.normalize())
    const [speaker, clear, frequency] = terms[code].map(s => s.normalize())
    assert.ok(getSceneRows('pharmacy', code)[1].line.normalize().includes(frequency), code)
    assert.ok(lines[3].includes(speaker) && lines[3].includes(clear), code)
    assert.ok(!lines.some(line => line.includes(frequency)), code)
    assert.doesNotMatch(lines.join(' '), /₹|\p{N}/u, code)
  }
})
