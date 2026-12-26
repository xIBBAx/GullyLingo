// Generate a learner's independent home-language guide using Sarvam Translate.
// One line at a time so a missing delimiter cannot shift a hint into the wrong turn.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as pause} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {languages} from '../src/languages.js'
import {SCENES} from '../src/scenes.js'

const chaiPrompts=[
 'Ask for one small cup of tea.', 'What would you like?',
 'Ask for a little less sugar.', 'How much sugar should I add?',
 'Ask how much you have to pay.', 'Here is your tea.'
]

// Each even index is the learner's goal. The following index explains the speaker's line.
export function sceneGuidePrompts() {
  return Object.fromEntries(['auto', 'pharmacy'].map(id => {
    const scene = SCENES[id]
    const lines = scene.stepsMeta.flatMap((row, step) => {
      if (id === 'pharmacy' && step === 1) {
        // Describe this fictional exchange indirectly. Never turn dosage into a learner instruction.
        if (row.targetIntent !== 'after_food' || row.meaning !== scene.vendor + ' asks if “after food” is clear.') {
          throw Error('Review the pharmacy timing prompt before translating.')
        }
      }
      return [row.goal, row.meaning]
    })
    return [id, lines]
  }))
}

// Preserve the request shape and key order of the original Chai prompt cache.
export function guideRequest(input, lang) {
  return {input, source_language_code:'en-IN', target_language_code:lang+'-IN', model:'mayura:v1', mode:'formal'}
}

export function cacheFile(request) {
  return '.private/guides/' + createHash('sha256').update(JSON.stringify(request)).digest('hex') + '.txt'
}

export function checkedLine(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || text.length > 175 || /[<>\r\n]|https?:|sk_/i.test(text)) throw Error('Invalid translation')
  return text
}

// Preserve original translations in the cache. Corrections address one existing
// translated line each and cannot add a scene, change English or reorder turns.
export function reviewedSceneGuides(raw, changes) {
  const result = structuredClone(raw)
  for (const [scene, byLanguage] of Object.entries(changes)) {
    if (!Object.hasOwn(result, scene)) throw Error('Unknown review scene: ' + scene)
    for (const [code, edits] of Object.entries(byLanguage)) {
      const lines = result[scene][code]
      if (!Object.hasOwn(languages, code) || !Array.isArray(lines)) throw Error('Unknown review language: ' + code)
      for (const [index, value] of Object.entries(edits)) {
        if (!/^\d+$/.test(index) || !Object.hasOwn(lines, index)) throw Error('Invalid review index: ' + index)
        lines[index] = checkedLine(value)
      }
    }
  }
  return result
}

async function translate(request) {
  // Offline checks, dry runs and complete cache hits do not need the server credential.
  await import('./sarvam.mjs')
  const key = process.env.SARVAM_API_KEY
  if (!key) throw Error('Set the server credential before translating.')
  const res = await fetch('https://api.sarvam.ai/translate', {
    method:'POST', headers:{'content-type':'application/json','api-subscription-key':key},
    body:JSON.stringify(request), redirect:'error', signal:AbortSignal.timeout(20000)
  })
  if (!res.ok) throw Error(request.target_language_code + ' translation HTTP ' + res.status)
  return checkedLine((await res.json()).translated_text)
}

async function main(args) {
  if (args.some(arg => !['--scenes', '--dry-run'].includes(arg))) {
    throw Error('Usage: node server/translate.mjs [--scenes] [--dry-run]')
  }
  const scenes = args.includes('--scenes')
  const dry = args.includes('--dry-run')
  const source = scenes ? sceneGuidePrompts() : {chai:chaiPrompts}
  const result = {}
  let missing = 0
  let hits = 0
  for (const [scene, prompts] of Object.entries(source)) {
    const guides = {en:prompts}
    for (const lang of Object.keys(languages)) {
      const lines = []
      for (const input of prompts) {
        const request = guideRequest(input, lang)
        const file = cacheFile(request)
        if (fs.existsSync(file)) {
          lines.push(checkedLine(fs.readFileSync(file, 'utf8')))
          hits++
        } else {
          missing++
          if (dry) continue
          const text = await translate(request)
          fs.mkdirSync('.private/guides', {recursive:true})
          fs.writeFileSync(file, text, {mode:0o600})
          lines.push(text)
          await pause(700)
        }
      }
      guides[lang] = lines
      if (!dry) console.log(scene, languages[lang][0], lines.length, 'hints')
    }
    result[scene] = guides
  }
  if (dry) {
    console.log(JSON.stringify({source, hits, missing}, null, 2))
    return
  }
  const json = value => JSON.stringify(value, null, 2) + '\n'
  if (scenes) {
    const changes = JSON.parse(fs.readFileSync('server/scene-guide-review.json', 'utf8'))
    fs.writeFileSync('src/scene-guides.json', json(reviewedSceneGuides(result, changes)))
  } else {
    // Apply the original Chai wording review only to the original guide.
    fs.writeFileSync('.private/generated-guides.json', json(result.chai))
    const changes = JSON.parse(fs.readFileSync('server/guide-review.json', 'utf8'))
    for (const [code,values] of Object.entries(changes)) Object.assign(result.chai[code], values)
    fs.writeFileSync('src/guides.json', json(result.chai))
  }
  console.log(missing, 'new translations,', hits, 'cache hits. Review before publishing.')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2))
}
