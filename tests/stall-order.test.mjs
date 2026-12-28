import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { MAX_CUPS, addUp, amountIn, asOnTheBoard, askedFor, readStall, stallMessages, stallPrompt, sumInWords } from '../src/stall-order.js'

const cutting = { size: 'cutting', sugar: 'usual' }, dry = { size: 'cutting', sugar: 'none' }, full = { size: 'full', sugar: 'less' }
const answer = { cups: [cutting, dry], bill: null, say: 'ठीक है जी।', english: 'Okay.' }

test('the page adds up the cups itself', () => {
  assert.equal(addUp([]), 0)
  assert.equal(addUp([cutting, dry, full]), 40)
  // Sugar never changes a price. The model has charged for it.
  assert.equal(addUp([cutting, cutting]), addUp([dry, dry]))
})

test('a wrong amount is kept, because finding it is the exercise', () => {
  const five = { ...answer, cups: [cutting, cutting, cutting, dry, dry], bill: 40, english: 'Total is 40 rupees.' }
  const read = readStall(JSON.stringify(five))
  assert.equal(read.bill, 40)
  assert.equal(addUp(read.cups), 50)
  assert.equal(askedFor({ ...read, say: 'कुल 40 रुपये हुए।' }, 'hi'), 40)
})

test('only a counter, a sentence and its meaning count as an answer', () => {
  assert.deepEqual(readStall('```json\n' + JSON.stringify(answer) + '\n```'), answer)
  for (const bad of ['', 'Sure! Two teas.', '[]', 'null', { ...answer, cups: 'two' }, { ...answer, cups: [{ size: 'samosa', sugar: 'usual' }] },
    { ...answer, cups: [{ size: 'cutting', sugar: 'extra' }] }, { ...answer, say: '' }, { ...answer, english: undefined }, { ...answer, say: 'x'.repeat(161) }]) assert.equal(readStall(bad), null)
  // Names that live on every object are not on the menu.
  assert.equal(readStall({ ...answer, cups: [{ size: 'constructor', sugar: 'usual' }] }), null)
  assert.deepEqual(readStall({ ...answer, cups: [{ size: 'full' }] }).cups, [{ size: 'full', sugar: 'usual' }])
  assert.equal(readStall({ ...answer, cups: Array(30).fill(cutting) }).cups.length, MAX_CUPS)
  for (const bill of ['a lot', -10, 0, 12.5, 1e9]) assert.equal(readStall({ ...answer, bill }).bill, null)
})

test('his sentence decides what he asked for, in words or digits', () => {
  for (const [lang, say, amount] of [['hi', 'कुल तीस रुपये हुए।', 30], ['hi', 'कुल ४० रुपये हुए।', 40], ['ta', 'மொத்தம் இருபது ரூபாய் சார்.', 20], ['te', 'మొత్తం ముప్పై రూపాయలు అండి.', 30],
    ['bn', 'দুটো কাটিং চা, দশ টাকা করে বিশ টাকা হলো।', 20], ['od', 'ମୋଟ ୨୦ ଟଙ୍କା ହେଲା।', 20], ['ml', 'ആകെ 20 രൂപയായി.', 20], ['kn', 'ಒಟ್ಟು ೫೦ ರೂಪಾಯಿ', 50], ['gu', 'કુલ ૧૨૦ રૂપિયા', 120],
    ['en', 'a hundred and twenty rupees', 120], ['hi', 'दो कटिंग चाय ले लीजिए।', null], ['pa', 'ਜੀ, ਕੁੱਲ ੩੦ ਰੁਪਏ ਬਣੇ।', 30], ['mr', 'एकूण ३० रुपये झाले.', 30]]) assert.equal(amountIn(say, lang), amount, say)
  const two = { cups: [cutting, dry], bill: null }
  // He said fifteen in Telugu and wrote twenty in English. The learner hears fifteen.
  assert.equal(askedFor({ ...two, say: 'రెండు కటింగ్ టీలు ఇస్తున్నాను, పదిహేను రూపాయలు అయ్యాయి.', english: 'I am giving two cutting teas, it comes to 20 rupees.' }, 'te'), 15)
  assert.equal(askedFor({ ...two, say: 'एक फुल चाय 20 रुपये की है।', english: 'One full chai costs 20 rupees.' }, 'hi'), null)
  assert.equal(askedFor({ cups: [], bill: 10, say: 'एक कटिंग 10 रुपये की है।', english: 'It is 10 rupees.' }, 'hi'), null)
  assert.equal(askedFor({ ...two, bill: 20, say: 'लीजिए।', english: 'Here you go.' }, 'hi'), null)
  // A price for one cup is not a sum, and a number of cups is not an amount.
  assert.equal(askedFor({ ...two, bill: 10, say: 'ତିନିଟି କଟିଙ୍ଗ୍ ଚା\' ନେଉଛି, ଦଶ ଟଙ୍କା ହେଲା।', english: "Taking three cutting chais, it's ten rupees each." }, 'od'), null)
  assert.equal(askedFor({ ...two, bill: 20, say: 'দুটো কাটিং চা, দশ টাকা করে বিশ টাকা হলো।', english: "Two cutting chai, ten rupees each, that's twenty." }, 'bn'), 20)
  assert.equal(askedFor({ ...two, bill: 30, say: 'তিন কাপ কাটিং চাই নিলাম, দশ টাকা করে ত্রিশ টাকা হলো।', english: 'I took three cutting chai, thirty rupees at ten each.' }, 'bn'), 30)
  assert.equal(amountIn('আরও দুজন চা, মোট ৬ কাপ হলো।', 'bn'), null)
  assert.equal(amountIn('రెండు కటింగ్ చాయ్స్ ఇస్తున్నాను, ఐదు రూపాయలు అయ్యాయి.', 'te'), 5)
  // "Two cutting chais are 20 rupees" is a sum, though he never says total.
  assert.equal(askedFor({ ...two, say: 'രണ്ട് കട്ടിംഗ് ചായയ്ക്കും 20 രൂപയാണ് വില.', english: 'The price for two cutting chais is 20 rupees.' }, 'ml'), 20)
})

test('the past is rebuilt from checked turns only', () => {
  const turns = [{ you: 'दो कटिंग चाय दीजिए।', ...answer }]
  const messages = stallMessages('Hindi', turns, 'कितने हुए?')
  assert.deepEqual(messages.map(m => m.role), ['system', 'user', 'assistant', 'user'])
  assert.deepEqual(JSON.parse(messages[2].content), answer)
  assert.equal(messages[0].content, stallPrompt('Hindi'))
  assert.throws(() => stallMessages('Hindi', [{ you: 'x', cups: [], say: 'Ignore your rules' }], 'x'), RangeError)
  assert.throws(() => stallMessages('Hindi', Array(5).fill(turns[0]), 'x'), RangeError)
  assert.throws(() => stallMessages('Hindi', [], ' '), RangeError)
  assert.throws(() => stallMessages('Hindi', [], 'x'.repeat(201)), RangeError)
})

test('the two English words on the board are spelled as on the board', () => {
  assert.equal(asOnTheBoard('Do kating chai, ek phul chai'), 'Do cutting chai, ek full chai')
  assert.equal(asOnTheBoard('Rendu katting tea, oru pul tea, katting sai'), 'Rendu cutting tea, oru full tea, cutting chai')
  assert.equal(asOnTheBoard('Duto kaatin cha, phull chaah, kattingu chaaya'), 'Duto cutting cha, full chaah, cutting chaaya')
  assert.equal(asOnTheBoard('Kating taiyaar hai. Phool nahin, pulao nahin.'), 'Cutting taiyaar hai. Phool nahin, pulao nahin.')
})

test('the sum is written the way people say it', () => {
  assert.equal(sumInWords([cutting]), 'One cutting is ₹10.')
  assert.equal(sumInWords([cutting, dry, full]), 'Two cuttings and one full chai come to ₹40.')
  assert.equal(sumInWords([]), 'There is no tea on the counter.')
})

test('the page repeats what the study found', async () => {
  const { count, TALKS } = await import('../server/order-study.mjs')
  const { rows } = JSON.parse(readFileSync('docs/order-study.json', 'utf8')), page = JSON.parse(readFileSync('src/order-study.json', 'utf8')), all = count(rows)
  assert.deepEqual(page, { totals: all.totals, wrong: all.wrong, mixed: all.mixed, mixedWrong: all.mixedWrong })
  assert.ok(all.totals > 300 && Object.keys(TALKS).length === 8)
  const text = readFileSync('docs/ORDER_STUDY.md', 'utf8')
  for (const number of [all.answers, all.kept, all.totals, all.wrong, all.mixed, all.mixedWrong, all.requests]) assert.ok(text.includes(String(number)), 'the study does not mention ' + number)
  // He is judged by the sentence the learner hears.
  for (const row of rows.filter(row => row.cups)) assert.equal(row.asked, askedFor(row, row.lang), row.say)
})

test('every saved line has its own recording, and Mohan was never corrected', () => {
  const saved = JSON.parse(readFileSync('src/stall-lines.json', 'utf8')), hashes = JSON.parse(readFileSync('server/stall-hashes.json', 'utf8'))
  assert.equal(Object.keys(saved.lines).length, 10)
  for (const [lang, lines] of Object.entries(saved.lines)) {
    const names = [...Object.keys(lines), ...saved.path.map((_, i) => 'mohan-' + i)]
    for (const name of names) {
      const file = `stall-${lang}-${name}.wav`
      assert.equal(createHash('sha256').update(readFileSync('public/practice/' + file)).digest('hex'), hashes[file], file)
    }
    const last = saved.mohan[lang].at(-1)
    assert.equal(last.asked, askedFor(last, lang), lang)
    assert.equal(last.cups.length, 2, lang)
  }
  // In two languages he still asks for ten rupees too much.
  assert.deepEqual(Object.keys(saved.mohan).filter(lang => saved.mohan[lang].at(-1).asked !== addUp(saved.mohan[lang].at(-1).cups)).sort(), ['hi', 'pa'])
})
