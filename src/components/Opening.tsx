import { languages } from '../languages.js'
import { teaSigns } from '../tea-signs.js'
import { Still } from '../stage/Still'
import type { LangCode } from '../types/gullylingo'

/**
 * The first thing anyone sees: a street being drawn, the word for tea standing
 * in it, and one thing to do.
 */
export function Opening({ lang, colour, onStart }: { lang: LangCode; colour: number; onStart: () => void }) {
  const word = teaSigns[lang]
  return (
    <section className="opening" data-stop="opening" data-scene="chai" data-word={word} data-colour={colour} aria-labelledby="openingTitle">
      <Still scene="chai" className="stop-still" />
      <div className="opening-words">
        <div data-clear="16">
          <h1 id="openingTitle">Say it like you live here.</h1>
          <p>Learn ten Indian languages at a tea stall, in an auto and at the chemist. Every line you say puts colour on the street.</p>
        </div>
        <p className="opening-word tea-sign" lang={lang === 'od' ? 'or' : lang}>{word}</p>
        <button type="button" id="start" className="btn-primary-arch" onClick={onStart}>Order a tea in {languages[lang][0]}</button>
      </div>
    </section>
  )
}
