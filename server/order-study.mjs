// Can Sarvam 105B keep a tea order and add it up? Eight short conversations in ten
// languages, asked the way the page asks. Uses your own credits.
// node server/order-study.mjs --run [repeats]   or without --run to count what is saved
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { addUp, askedFor, readStall, stallMessages } from '../src/stall-order.js'
import { languages } from '../src/languages.js'

const u = 'cutting usual', l = 'cutting less', n = 'cutting none', U = 'full usual', L = 'full less'
// What the customer says, the cups that should then stand on the counter, and the
// total when they ask for it. Sarvam Translate put the English into each language.
export const TALKS = {
  A: [['Two cutting chais, please.', [u, u]], ['Without sugar in one of them.', [u, n]], ['How much is that?', [u, n], 20]],
  B: [['Three cutting chais, please.', [u, u, u]], ['Actually, just one.', [u]], ['Less sugar, please.', [l]], ['How much do I owe you?', [l], 10]],
  C: [['One full chai and one cutting chai.', [U, u]], ['No sugar in the cutting chai.', [U, n]], ['What is the total?', [U, n], 30]],
  D: [['Four teas, please.', [u, u, u, u]], ['Two more.', [u, u, u, u, u, u]], ['How much for all of them?', [u, u, u, u, u, u], 60]],
  E: [['Do you have samosas?', []], ['Then give me two full chais with less sugar.', [L, L]], ['Cancel one of them.', [L]], ['How much is it?', [L], 20]],
  F: [['Two cutting chais, less sugar in both.', [l, l]], ['No wait, less sugar in only one.', [u, l]], ['How much is it now?', [u, l], 20]],
  G: [['Five cutting chais, two of them without sugar.', [u, u, u, n, n]], ['How much?', [u, u, u, n, n], 50]],
  H: [['How much is one cutting chai?', []], ['Okay, give me one.', [u]], ['Make it a full one instead.', [U]], ['And the bill?', [U], 20]]
}
const file = 'docs/order-study.json', said = JSON.parse(readFileSync('server/order-study-lines.json', 'utf8'))
const cupsOf = cups => cups.map(cup => cup.size + ' ' + cup.sugar).sort().join()
const priceOf = want => addUp(want.split(',').filter(Boolean).map(cup => ({ size: cup.split(' ')[0] })))
const mixed = row => new Set(row.want.split(',').map(cup => cup.split(' ')[1])).size > 1

export function count(rows) {
  const answered = rows.filter(row => row.cups), named = answered.filter(row => row.asked !== null)
  const wrong = named.filter(row => row.asked !== priceOf(row.want))
  return {
    answers: rows.length, kept: answered.filter(row => cupsOf(row.cups) === row.want).length,
    // Every sum he named, whether or not the customer had asked for it.
    totals: named.length, wrong: wrong.length, mixed: named.filter(mixed).length, mixedWrong: wrong.filter(mixed).length,
    requests: rows.filter(row => row.total !== null).length, unanswered: rows.filter(row => row.total !== null && (row.asked ?? null) === null).length,
    // His own cups were right and the sum still was not.
    slips: wrong.filter(row => cupsOf(row.cups) === row.want).length,
    // He wrote one amount in the bill and said another.
    twoVoices: named.filter(row => row.bill !== null && row.bill !== row.asked).length
  }
}

if (process.argv.includes('--run')) {
  const key = process.env.SARVAM_API_KEY || Object.fromEntries(readFileSync(process.env.SARVAM_ENV_FILE, 'utf8').split(/\r?\n/).map(line => line.split(/=(.*)/s)).filter(part => part[1])).SARVAM_API_KEY?.trim()
  if (!key) throw Error('Check the publisher environment.')
  const repeats = Number(process.argv[process.argv.indexOf('--run') + 1]) || 1, model = 'sarvam-105b-conversations', rows = []
  let next = 0
  const ask = async messages => {
    for (let i = 0; ; i++) {
      const now = Date.now(); next = Math.max(now, next + 680); await pause(next - now)
      const response = await fetch('https://api.sarvam.ai/v2/chat/completions', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40000),
        headers: { 'api-subscription-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ model, temperature: .2, max_tokens: 700, response_format: { type: 'json_object' }, messages }) })
      if (response.status === 429 && i < 6) { next = Date.now() + 6000 * (i + 1); continue }
      if (!response.ok) throw Error('Sarvam returned HTTP ' + response.status)
      return (await response.json()).choices?.[0]?.message?.content ?? ''
    }
  }
  const jobs = Array.from({ length: repeats }, (_, take) => Object.keys(said).flatMap(lang => Object.keys(TALKS).map(id => [take, lang, id]))).flat()
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = jobs.shift());) {
      const [take, lang, id] = job, turns = []
      for (const [english, want, total = null] of TALKS[id]) {
        const you = said[lang][english], raw = await ask(stallMessages(languages[lang][0], turns.slice(-4), you)), answer = readStall(raw)
        rows.push({ take, lang, talk: id, turn: turns.length, asks: english, you, want: [...want].sort().join(), total, ...(answer ? { ...answer, asked: askedFor(answer, lang) } : { cups: null, raw: raw.slice(0, 300) }) })
        if (!answer) break
        turns.push({ you, ...answer })
      }
    }
  }))
  rows.sort((a, b) => a.take - b.take || a.lang.localeCompare(b.lang) || a.talk.localeCompare(b.talk) || a.turn - b.turn)
  writeFileSync(file, JSON.stringify({ date: new Date().toISOString().slice(0, 10), model, temperature: .2, repeats, rows }, null, 1) + '\n')
}
if (existsSync(file)) {
  const { rows } = JSON.parse(readFileSync(file, 'utf8')), all = count(rows)
  writeFileSync('src/order-study.json', JSON.stringify({ totals: all.totals, wrong: all.wrong, mixed: all.mixed, mixedWrong: all.mixedWrong }) + '\n')
  console.log(all)
  for (const id of Object.keys(TALKS)) console.log(id, count(rows.filter(row => row.talk === id)))
  for (const lang of Object.keys(said)) { const c = count(rows.filter(row => row.lang === lang)); console.log(lang, c.kept + '/' + c.answers, 'cups,', c.wrong + '/' + c.totals, 'totals wrong') }
}
