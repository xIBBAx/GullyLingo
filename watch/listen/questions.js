// The first question falls after Mohan's quote. The second comes after
// the uninterrupted passenger reply. Neither requires a microphone.
export const rounds = [
  {
    at: 31.4, replay: 24.75, label: 'Replay Mohan',
    prompt: 'Two teas at ₹10 each. What do you owe?',
    choices: [10, 20], correct: 20,
    reason: 'Less sugar in both cups still means two teas. Mohan quoted the price of one.'
  },
  {
    at: 73.38, replay: 65.83, label: 'Replay Ravi',
    prompt: 'The meter reads ₹120. How much is Ravi asking for?',
    choices: [120, 140, 150], correct: 140,
    reason: 'Ravi asks for ₹20 on top of the ₹120 meter fare.'
  }
]

// A seek establishes a new position. Only normal playback across a cue
// should interrupt the viewer. Seeking back enables the same question again.
export function crossing(before, now) {
  if (!Number.isFinite(before) || !Number.isFinite(now) || now <= before) return null
  return rounds.find(round => before < round.at && round.at <= now && now < round.at + 0.6) ?? null
}

export function installQuestions(player, doc) {
  const option = doc.getElementById('pause-on-question')
  const panel = doc.getElementById('question')
  const prompt = doc.getElementById('prompt')
  const answers = doc.getElementById('choices')
  const explanation = doc.getElementById('reason')
  const replay = doc.getElementById('replay')
  const resume = doc.getElementById('resume')
  const synopsis = doc.getElementById('synopsis')
  let last = player.currentTime
  let active = null
  let frame = null

  function clear() {
    last = player.currentTime
    if (!active) return
    active = null
    panel.hidden = true
    synopsis.hidden = false
    answers.replaceChildren()
    explanation.textContent = ''
  }

  function ask(round) {
    active = round
    player.pause()
    prompt.textContent = round.prompt
    replay.textContent = round.label
    for (const value of round.choices) {
      const button = doc.createElement('button')
      button.type = 'button'
      button.textContent = '₹' + value
      button.setAttribute('aria-pressed', 'false')
      button.addEventListener('click', () => {
        for (const choice of answers.children) choice.setAttribute('aria-pressed', String(button === choice))
        const result = value === round.correct ? 'Right, ₹' + value + '. ' : 'It comes to ₹' + round.correct + '. '
        explanation.textContent = result + round.reason
        if (doc.activeElement === button || doc.activeElement === doc.body) {
          panel.scrollIntoView({ block: 'nearest' })
        }
      })
      answers.append(button)
    }
    synopsis.hidden = true
    panel.hidden = false
    if (doc.activeElement === player || doc.activeElement === option || doc.activeElement === doc.body) {
      prompt.focus({ preventScroll: true })
      panel.scrollIntoView({ block: 'nearest' })
    }
  }
  function observe() {
    const now = player.currentTime
    const next = crossing(last, now)
    last = now
    if (!next || !option.checked || active || player.seeking || player.paused) return
    if (doc.fullscreenElement || doc.pictureInPictureElement || player.webkitDisplayingFullscreen) return
    if (!doc.hidden) ask(next)
  }
  function cancel() {
    if (frame !== null) player.cancelVideoFrameCallback(frame)
    frame = null
  }
  function arm() {
    if (frame !== null || !option.checked || player.paused || !player.requestVideoFrameCallback) return
    frame = player.requestVideoFrameCallback(() => {
      frame = null
      observe()
      arm()
    })
  }
  function reset() {
    cancel()
    clear()
    arm()
  }
  async function backToFilm(repeat) {
    if (!active) return
    const time = repeat ? active.replay : player.currentTime
    clear()
    if (repeat) player.currentTime = time
    player.focus({ preventScroll: true })
    player.scrollIntoView({ block: 'nearest' })
    try {
      await player.play()
    } catch (error) {
      if (error.name !== 'AbortError') doc.getElementById('status').textContent = 'Use the player’s play button to continue.'
    }
  }
  replay.addEventListener('click', () => backToFilm(true))
  resume.addEventListener('click', () => backToFilm(false))
  option.addEventListener('change', reset)
  player.addEventListener('pause', cancel)
  player.addEventListener('play', reset)
  player.addEventListener('timeupdate', observe)
  for (const event of ['seeking', 'seeked', 'ended', 'emptied', 'error']) player.addEventListener(event, reset)
  option.closest('label').hidden = false
}

if (typeof document !== 'undefined') installQuestions(document.getElementById('player'), document)
