import React, { useEffect, useRef, useState } from 'react'
import diagnostics from '../diagnostics.json'
import { languages } from '../languages.js'
import type { LangCode } from '../types/gullylingo'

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
  const [city, setCity] = useState(first.city)
  const [language, setLanguage] = useState<LangCode>(first.lang)
  const [goal, setGoal] = useState(first.goal)
  const [drill, setDrill] = useState(first)
  const [origin, setOrigin] = useState('Saved example')
  const [done, setDone] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [])

  function restore(item: typeof first) {
    generation.current++
    setCity(item.city)
    setLanguage(item.lang)
    setGoal(item.goal)
    setDrill(item)
    setDone([])
    setOrigin('Saved example')
    setStatus('Loaded the saved ' + item.city + ' drill.')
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
      setDone([])
      setOrigin(cache === 'hit' || data.cached ? 'Saved Cowork response' : 'Live Cowork response')
      setStatus('Ready to practise. ' + Number(data.latencyMs || latencyMs) + ' ms.')
    } catch (error) {
      if (request !== generation.current) return
      setStatus((error as { status?: number }).status === 429
        ? 'Hourly planning limit reached. Both saved drills are available.'
        : 'No complete drill arrived. Your previous drill is still available.')
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }

  return (
    <section className="practice-section" id="cityPractice" aria-labelledby="coworkCoachHeading">
      <header>
        <strong>Sarvam Cowork · Managed Agents</strong>
        <h2 id="coworkCoachHeading">Rehearse an errand in three steps</h2>
        <p>Try a saved example or give the street coach a situation. Leave out names, addresses and personal details.</p>
      </header>
      <div className="practice-actions" role="group" aria-label="Saved Cowork drills">
        {presets.map(item => (
          <button type="button" key={item.city} className="practice-listen" onClick={() => restore(item)}>
            {item.city === 'Chennai' ? 'Chennai · Change a tea order' : 'Bengaluru · Ask for the meter'}
          </button>
        ))}
      </div>
      <form id="coworkPlanForm" className="city-form" onSubmit={submit}>
        <label>City
          <select id="coworkCitySelect" value={city} disabled={busy} onChange={e => setCity(e.target.value)}>
            {cityList.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Spoken language
          <select id="coworkLang" value={language} disabled={busy} onChange={e => setLanguage(e.target.value as LangCode)}>
            {Object.entries(languages).map(([id, value]) => <option key={id} value={id}>{value[0]}</option>)}
          </select>
        </label>
        <label>Situation
          <textarea id="coworkGoalInput" value={goal} disabled={busy} required rows={3} maxLength={160}
            onChange={e => setGoal(e.target.value)} />
        </label>
        <button type="submit" id="coworkPlanBtn" className="btn-primary-arch" disabled={busy || !isLive || !goal.trim()}>
          {busy ? 'Planning…' : isLive ? 'Plan a drill' : 'Planner offline'}
        </button>
      </form>
      <p id="coworkStatus" role="status">{status}</p>
      <div>
        <h3>{drill.city} · {languages[drill.lang][0]}</h3>
        <p>{origin} · Say each line aloud, then mark it complete.</p>
      </div>
      <ol className="cowork-steps-list">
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
      {done.length === 3 && <button type="button" className="practice-listen" onClick={() => setDone([])}>Practise again</button>}
    </section>
  )
}
