// Leave the first request for the movie to the viewer. Native controls and
// the transcript also work when scripts or media playback are unavailable.
const player = document.querySelector('#player')
const status = document.querySelector('#status')
const chapters = document.querySelectorAll('[data-start]')
const start = new URLSearchParams(location.search).get('t')

function showFallback() {
  status.textContent = 'Couldn’t play the film here. Try the download or read the transcript below.'
}

for (const chapter of chapters) {
  const seconds = Number(chapter.dataset.start)
  chapter.hidden = false
  if (start === chapter.dataset.start && seconds > 0) {
    player.currentTime = seconds
    status.textContent = 'Press play to start at ' + chapter.textContent.split(' ').at(-1) + '.'
  }
  chapter.addEventListener('click', async () => {
    player.scrollIntoView({ block: 'center' })
    player.focus({ preventScroll: true })
    try {
      player.currentTime = seconds
      await player.play()
    } catch (error) {
      if (error.name !== 'AbortError') showFallback()
    }
  })
}
player.addEventListener('playing', () => { status.textContent = '' })
player.addEventListener('error', showFallback)
player.querySelector('source').addEventListener('error', showFallback)
