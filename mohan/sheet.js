// Direct WAV links still work when scripts or HTML audio are unavailable.
const key = document.querySelector('#key')
let current

function finish(item, failed = false) {
  if (!item || item !== current) return
  current = null
  const { audio, button, message } = item
  audio.onended = audio.onerror = audio.onpause = null
  if (!audio.ended) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  button.removeAttribute('data-playing')
  button.querySelector('.verb').textContent = 'Play'
  if (failed) {
    message.textContent = button.dataset.name + ' could not play. Select Play to retry.'
    if (button === document.activeElement) message.scrollIntoView({ block: 'nearest' })
  }
}

function enhance(link) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'clip'
  button.dataset.name = link.dataset.name
  button.append(...link.childNodes)
  const message = document.createElement('p')
  message.className = 'audio-error screen'
  message.setAttribute('role', 'alert')
  link.replaceWith(button)
  const row = button.closest('.case')
  if (row) row.append(message)
  else button.after(message)

  button.addEventListener('click', async () => {
    const stop = current?.button === button
    finish(current)
    if (stop) return
    message.textContent = ''
    const audio = new Audio()
    const item = current = { audio, button, message }
    button.dataset.playing = ''
    button.querySelector('.verb').textContent = 'Stop'
    audio.onended = () => finish(item)
    audio.onpause = () => { if (!audio.ended) finish(item) }
    audio.onerror = () => finish(item, true)
    audio.src = link.href
    try {
      await audio.play()
    } catch {
      // A stopped or replaced clip can reject its earlier play request.
      finish(item, true)
    }
  })
}

if (window.Audio) document.querySelectorAll('a.clip').forEach(enhance)
window.addEventListener('pagehide', () => finish(current))
document.addEventListener('visibilitychange', () => { if (document.hidden) finish(current) })
key.addEventListener('toggle', () => {
  if (!key.open && current && key.contains(current.button)) finish(current)
})

const digits = new Map()
for (const zero of '0०০੦૦୦௦౦೦൦෦٠۰') {
  for (let i = 0; i < 10; i++) digits.set(String.fromCodePoint(zero.codePointAt(0) + i), i)
}
function readNumber(value, money) {
  const raw = money ? value.trim().replace(/^₹\s*/u, '') : value.trim()
  const number = raw.replace(/\p{Nd}/gu, c => digits.get(c) ?? c)
  return /^\d{1,3}$/.test(number) ? Number(number) : null
}

const rows = {
  A: [1, 1, 10, 10, 'Listen for “ek hi”. Does the customer still want both teas?',
    'Which of the final cups gets less sugar?', 'Listen for “das rupaye” in the last line.'],
  B: [2, 1, 20, 20, '“Ek mein” describes the sugar in a cup. Count the regular tea too.',
    'One tea gets the usual amount of sugar. Count only the less sweet tea.', 'Listen for the total after “das-das rupaye”.'],
  C: [2, 2, 20, 10, 'Does “dono mein” cancel a tea or describe both?',
    '“Dono mein” applies the same preference to both teas.', 'Replay the words after “kul”. Enter the amount Mohan actually says.']
}
const fields = [...document.querySelectorAll('.fields input')]
const check = document.querySelector('#check')
const feedback = document.querySelector('#feedback')
const result = document.querySelector('#result')

function resetFeedback() {
  if (!result.textContent) return
  for (const input of fields) {
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
  }
  result.textContent = ''
  feedback.replaceChildren()
}

for (const input of fields) input.addEventListener('input', () => {
  if (!result.textContent) return
  document.getElementById(input.id + '-hint')?.remove()
  const pending = document.querySelector('#missing')
  if (pending && !pending.querySelector('a')) pending.remove()
  input.removeAttribute('aria-invalid')
  input.removeAttribute('aria-describedby')
  result.textContent = 'Answers changed. Check again when you’re ready.'
})
check.addEventListener('click', () => {
  finish(current)
  resetFeedback()
  const pending = document.createElement('li')
  pending.id = 'missing'
  const reminder = document.createElement('span')
  reminder.id = 'missing-note'
  reminder.textContent = 'Fill in the blank fields.'
  pending.append(reminder)
  let missed = 0
  for (const input of fields) {
    const [letter, field] = input.id.split('-')
    const index = ['cups', 'sugar', 'due', 'heard'].indexOf(field)
    const value = readNumber(input.value, index > 1)
    const row = rows[letter]
    if (value === row[index]) continue
    missed++
    const back = document.createElement('a')
    back.href = '#' + input.id
    back.textContent = letter + ' · ' + input.labels[0].firstChild.textContent
    input.setAttribute('aria-invalid', 'true')
    if (!input.value.trim()) {
      back.id = input.id + '-hint'
      pending.append(' ', back)
      input.setAttribute('aria-describedby', reminder.id)
      continue
    }
    const item = document.createElement('li')
    item.id = input.id + '-hint'
    const hint = value === null ? 'Enter a whole number using digits such as 2 or २.'
      : [row[4], row[5], 'Multiply the final cup count by ₹10.', row[6]][index]
    item.append(back, ' ', hint)
    feedback.append(item)
    input.setAttribute('aria-describedby', item.id)
  }
  if (pending.querySelector('a')) feedback.append(pending)
  result.textContent = missed
    ? (fields.length - missed) + ' of 12 match. Select a hint to return to that field.'
    : 'All 12 match. Open the key to see what Samvaad graded.'
  result.scrollIntoView({block: 'nearest'})
})
check.hidden = false

// Keep the key on paper even when the learner has left it folded on screen.
let wasOpen
window.addEventListener('beforeprint', () => {
  finish(current)
  wasOpen = key.open
  key.open = true
})
window.addEventListener('afterprint', () => { key.open = wasOpen })

// A first visit through the shared worksheet should work on the return
// journey too. The same service worker owns every clip and verifies the bytes.
if (import.meta.env.MODE === 'pages' && 'serviceWorker' in navigator) {
  const workers = navigator.serviceWorker
  const section = document.querySelector('#offline')
  const save = document.querySelector('#save')
  const saved = document.querySelector('#saved')
  let active
  function saveAudio(requested) {
    const target = workers.controller
    if (!target || active?.target === target) return
    const { port1, port2 } = new MessageChannel()
    active = { target, port1 }
    save.setAttribute('aria-disabled', 'true')
    if (requested) saved.textContent = 'Saving the three conversations…'
    function finishSave(result) {
      clearTimeout(timer)
      port1.close()
      if (active?.port1 !== port1) return
      active = null
      // A previous controller may not understand the worksheet yet.
      save.removeAttribute('aria-disabled')
      if (!result && !requested) return
      section.hidden = false
      const hadFocus = document.activeElement === save
      save.hidden = result?.saved === 11 && result.total === 11
      if (save.hidden) {
        saved.textContent = 'All 11 clips are ready offline, including the linked conversations.'
        if (hadFocus) saved.focus({ preventScroll: true })
      } else if (requested) {
        saved.textContent = result ? result.saved + ' of 11 clips saved. Reconnect and try again.'
          : 'Couldn’t confirm the download. Try again.'
      } else {
        saved.textContent = ''
      }
    }
    const timer = setTimeout(() => finishSave(null), 30000)
    port1.onmessage = event => finishSave(event.data)
    try {
      target.postMessage(requested ? 'save-orders' : 'save-worksheet', [port2])
    } catch {
      finishSave(null)
    }
  }
  save.addEventListener('click', () => saveAudio(true))
  const prepare = () => saveAudio(false)
  workers.addEventListener('controllerchange', prepare)
  window.addEventListener('online', prepare)
  void workers.register('../sw.js', { scope: '../' }).then(prepare, prepare)
}
