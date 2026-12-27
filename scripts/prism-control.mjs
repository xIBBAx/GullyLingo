import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { PAIR_BENCH } from '../server/field-study-pairs.mjs'
import study from '../src/field-study.json' with { type: 'json' }

// Each training example is one language, regardless of how many transcripts it has.
// No other language in the scene, or a disagreement, means abstain.
function sceneChoice(scene, training) {
  const labels = new Set(training.filter(p => p.scene === scene).map(p => p.intentKey))
  return labels.size === 1 ? [...labels][0] : null
}

export function compareIntents(pairs, prompts) {
  const byCode = new Map(prompts.map(p => [p.code, p]))
  assert.equal(byCode.size, prompts.length, 'Duplicate prompt language')
  assert.equal(new Set(pairs.map(p => p.code)).size, pairs.length, 'Duplicate study language')
  assert.equal(pairs.length, prompts.length, 'Missing language pair')
  const rows = []
  const texts = new Set()
  let clips = 0, identical = 0
  for (const pair of pairs) {
    const { code, scene } = pair
    const prompt = byCode.get(code)
    assert.ok(prompt, 'Unknown study language ' + code)
    assert.equal(scene, prompt.scene, 'Scene mismatch for ' + code)
    assert.equal(pair.language, prompt.lang, 'Language mismatch for ' + code)
    const keys = Object.keys(prompt.intents)
    assert.ok(keys.length === 4 && keys.includes(prompt.intentKey), 'Invalid criteria for ' + code)
    const first = keys[0]
    const predicted = sceneChoice(scene, prompts.filter(p => p.code !== code))
    for (const kind of ['native', 'codemix']) {
      const sample = pair[kind]
      assert.equal(sample.input, prompt[kind], 'Input mismatch for ' + code + ' ' + kind)
      clips++
      for (const source of ['saaras', 'dictate']) {
        const { transcript, intentMatch } = sample[source]
        assert.ok(typeof transcript === 'string' && transcript.trim(), 'Missing transcript')
        assert.equal(typeof intentMatch, 'boolean', 'Missing intent verdict')
        texts.add(transcript)
        rows.push({ code, scene, kind, source, expected: prompt.intentKey, intentMatch, first, predicted })
      }
      if (sample.saaras.transcript === sample.dictate.transcript) identical++
    }
  }
  return { rows, clips, identical, distinct: texts.size }
}

export function tally(rows) {
  return {
    records: rows.length,
    recorded: rows.filter(r => r.intentMatch).length,
    firstKey: rows.filter(r => r.first === r.expected).length,
    sceneOnly: rows.filter(r => r.predicted === r.expected).length,
    abstained: rows.filter(r => r.predicted === null).length
  }
}

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function checkPublished(pairs = study.pairs, prompts = PAIR_BENCH) {
  // Pin the reviewed inputs, including key order. This checks local data integrity,
  // not what order the remote service ultimately used or how it reached a choice.
  assert.equal(digest(prompts), 'aa2bcabf0e6a75859954b3a0982f16e0bbd03ca08a3ec9387f79905dee52b9d7', 'Study definitions changed')
  assert.equal(digest(pairs), 'f67c3a3d012908eed40ec10adbdd8def9fa603aa577f08978edca9cd0185eb31', 'Published pairs changed')
  return compareIntents(pairs, prompts)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { rows, clips, identical, distinct } = checkPublished()
  const languages = new Set(rows.map(r => r.code))
  console.log(`${languages.size} languages, ${clips} synthetic clips, ${rows.length} transcript records, ${distinct} distinct strings.`)
  console.log(`Saaras and Dictate returned identical text on ${identical}/${clips} clips.\n`)
  console.log('Scene | Recorded matches | First criterion key | Scene only, language held out')
  function report(label, group) {
    const { records, recorded, firstKey, sceneOnly } = tally(group)
    console.log(`${label} | ${recorded}/${records} | ${firstKey}/${records} | ${sceneOnly}/${records}`)
  }
  for (const scene of new Set(rows.map(r => r.scene))) report(scene, rows.filter(r => r.scene === scene))
  report('All', rows)
  console.log('\nBoth controls ignore the transcript. The match count cannot establish whether Prism needed it.')
}
