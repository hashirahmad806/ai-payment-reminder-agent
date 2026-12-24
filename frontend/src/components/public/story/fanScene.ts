import { PROFILES } from '../publicData'
import { drawCard } from './cardArt'
import type { SceneBuild } from './stage3d'

/** Solutions: one card for each kind of lending. The picked one comes to the front. */
export const build: SceneBuild = ({ root, colour, texture, card }) => {
  const cards = PROFILES.map((profile, index) => {
    const face = { title: profile.title, detail: profile.sample.invoice, amount: profile.sample.amount, date: profile.facts[0].value, status: 'Example', tone: 'primary' as const }
    const built = card(texture(drawCard(face, colour)), index % 2 ? colour('primary') : colour('primary-lift'))
    root.add(built.card)
    return built
  })
  return ({ at, pick, opening, pointer }) => {
    root.rotation.set(pointer.y * 0.1 + 0.05, pointer.x * 0.18 - 0.34 - at * 0.5, 0.03)
    cards.forEach(({ card: item, shell, print }, index) => {
      const away = index - pick
      const far = Math.abs(away)
      const spread = 0.35 + 0.65 * opening + at * 0.7
      item.position.set(away * 0.42 * spread, away * 0.74 * spread, 1.1 - far * 1.15 * spread)
      item.rotation.set(away * 0.2, 0, -away * 0.05)
      const solid = Math.max(0.25, 1 - far * 0.2)
      shell.opacity = solid
      print.opacity = solid
    })
  }
}
