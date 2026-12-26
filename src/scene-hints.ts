import chai from './guides.json'
import other from './scene-guides.json'
import type { HintLangCode, SceneId } from './types/gullylingo'

const guides = { chai, ...other }

export function guidesFor(scene: SceneId, language: HintLangCode, turn: number) {
  const lines = guides[scene][language]
  return { goal: lines[turn * 2], meaning: lines[turn * 2 + 1] }
}
