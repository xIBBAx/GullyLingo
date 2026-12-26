export function SpeakerIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
      {playing ? <path fill="currentColor" d="M5 5h14v14H5z" /> :
        <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"
          d="M3 9h4v6h-4z M7 9l6-5v16l-6-5 M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14"/>}
    </svg>
  )
}
