import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import diagnostics from '../diagnostics.json'
import { languages } from '../languages.js'
import type { LangCode } from '../types/gullylingo'
import { revealDetails } from './revealDetails'

interface Planner {
  isLive: boolean
  lang: LangCode
  plan: (city: string, lang: LangCode, goal: string) => Promise<{
    data: Record<string, unknown>; latencyMs: number; cache: string
  }>
}

const saved = diagnostics.coworkCoach
const presets = [
  { city: saved.sampleCity, lang: 'kn' as LangCode, goal: saved.sampleGoal, steps: saved.sampleSteps },
  { city: saved.chennai.city, lang: 'ta' as LangCode, goal: saved.chennai.goal, steps: saved.chennai.steps }
]
const cityList = ['Bengaluru', 'Mumbai', 'Chennai', 'Hyderabad', 'Kolkata', 'Ahmedabad', 'Kochi', 'Pune']

export function CityPractice({ isLive, lang, plan }: Planner) {
  const first = presets.find(d => d.lang === lang) || presets[0]
  const [drill, setDrill] = useState(first)
  // Follow the selected example until the learner starts a custom draft.
  const [draft, setDraft] = useState<Pick<typeof first, 'city' | 'lang' | 'goal'> | null>(null)
  const { city, lang: language, goal } = draft ?? drill
  const [origin, setOrigin] = useState('Saved example')
  const [done, setDone] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const generation = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const notice = useRef<HTMLParagraphElement>(null)
  const focusNext = useRef<HTMLElement | null>(null)
  useEffect(() => () => { generation.current++ }, [])

  useLayoutEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: target === heading.current ? 'start' : 'nearest' })
  })

  function restart() {
    setDone([])
    focusNext.current = heading.current
  }

  function restore(item: typeof first) {
    generation.current++
    setDrill(item)
    restart()
    setOrigin('Saved example')
    setStatus('')
    setBusy(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!goal.trim() || busy || !isLive) return
    const request = ++generation.current
    setBusy(true)
    setStatus('Asking the Cowork street coach for a ' + languages[language][0] + ' drill…')
    try {
      const { data, cache, latencyMs } = await plan(city, language, goal.trim())
      if (request !== generation.current) return
      const steps = data.steps
      if (!Array.isArray(steps) || steps.length !== 3 || steps.some(s => typeof s !== 'string' || !s.trim())) {
        throw Error('Incomplete drill')
      }
      setDrill({ city, lang: language, goal: goal.trim(), steps })
      restart()
      setOrigin(cache === 'hit' || data.cached ? 'Saved Cowork response' : 'Live Cowork response')
      setStatus('Ready to practise. ' + Number(data.latencyMs || latencyMs) + ' ms.')
    } catch (error) {
      if (request !== generation.current) return
      focusNext.current = notice.current
      setStatus((error as { status?: number }).status === 429
        ? 'Hourly planning limit reached. Both saved drills are available.'
        : 'No complete drill arrived. Your previous drill is still available.')
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }

  return (
    <section className="practice-section" id="cityPractice" tabIndex={-1} aria-labelledby="coworkCoachHeading">
      <header>
        <strong>Sarvam Cowork · Managed Agents</strong>
        <h2 id="coworkCoachHeading" tabIndex={-1}>Rehearse an errand in three steps</h2>
      </header>
      <div className="practice-actions" role="group" aria-label="Saved Cowork drills">
        {presets.map(item => (
          <button type="button" key={item.city} className="practice-listen" onClick={() => restore(item)}>
            {item.city === 'Chennai' ? 'Chennai · Change a tea order' : 'Bengaluru · Ask for the meter'}
          </button>
        ))}
      </div>
      <div>
        <h3 id="coworkDrillHeading" ref={heading} tabIndex={-1} aria-describedby="coworkDrillInfo">
          {drill.city} · {languages[drill.lang][0]}
        </h3>
        <p id="coworkDrillInfo">{origin} · Say each line aloud, then mark it complete.</p>
      </div>
      <ol className="cowork-steps-list" aria-labelledby="coworkDrillHeading">
        {drill.steps.map((step, idx) => (
          <li key={idx}>
            <label className="city-task">
              <input type="checkbox" checked={done.includes(idx)} onChange={e => setDone(e.target.checked ? [...done, idx] : done.filter(x => x !== idx))} />
              <span>{step}</span>
            </label>
          </li>
        ))}
      </ol>
      <p role="status">{done.length === 3 ? 'All three lines rehearsed. Try them again without looking.' : done.length + ' of 3 rehearsed'}</p>
      {done.length === 3 && <button type="button" className="practice-listen" onClick={restart}>Practise again</button>}
      <details onToggle={revealDetails}>
        <summary>{isLive ? 'Plan your own drill' : 'Custom planner · Offline'}</summary>
        <p>Describe your errand. Leave out names, addresses and personal details.</p>
        <form id="coworkPlanForm" className="city-form" onSubmit={submit}>
          <label>City
            <select id="coworkCitySelect" value={city} disabled={busy}
              onChange={e => setDraft({ city: e.target.value, lang: language, goal })}>
              {cityList.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Spoken language
            <select id="coworkLang" value={language} disabled={busy}
              onChange={e => setDraft({ city, lang: e.target.value as LangCode, goal })}>
              {Object.entries(languages).map(([id, value]) => <option key={id} value={id}>{value[0]}</option>)}
            </select>
          </label>
          <label>Situation
            <textarea id="coworkGoalInput" value={goal} disabled={busy} required rows={3} maxLength={160}
              onChange={e => setDraft({ city, lang: language, goal: e.target.value })} />
          </label>
          <button type="submit" id="coworkPlanBtn" className="btn-primary-arch" disabled={busy || !isLive || !goal.trim()}>
            {busy ? 'Planning…' : isLive ? 'Plan a drill' : 'Planner offline'}
          </button>
        </form>
      </details>
      <p id="coworkStatus" ref={notice} role="status" tabIndex={-1}>{status}</p>
    </section>
  )
}
