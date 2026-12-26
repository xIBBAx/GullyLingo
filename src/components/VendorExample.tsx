import { vendorExample } from '../vendor-example.js'
import type { LangCode, SceneId } from '../types/gullylingo'

export function VendorExample({ scene, lang }: { scene: SceneId; lang: LangCode }) {
  const { vendor, language, tag, turns } = vendorExample(scene, lang)
  return (
    <details>
      <summary>Read the {language} lesson example with {vendor}</summary>
      {scene === 'chai' && <p>You ordered one cutting chai. Ask for the total.</p>}
      {scene === 'pharmacy' && <p>Practise asking for a receipt. The amount is fictional.</p>}
      {turns.map(({ speaker, text, roman, gloss }) => (
        <div className="practice-example" key={text}>
          <p><strong>{speaker}</strong> · <bdi lang={tag}>{text}</bdi></p>
          <p lang={tag + '-Latn'}>{roman}</p>
          <p lang="en">{gloss}</p>
        </div>
      ))}
    </details>
  )
}
