import { Euler, Quaternion, Vector3 } from 'three'
import { PIPELINE } from '../publicData'
import { drawStage } from './cardArt'
import type { SceneBuild } from './stage3d'
import { stackWeight } from './timeline'

const GAP = 0.6
const HUMAN = 3

/** How it works: six plates in a stack. Scrolling pulls out one at a time and turns it to the visitor. */
export const build: SceneBuild = ({ root, colour, texture, card }) => {
  const plates = PIPELINE.map((stage, index) => {
    const human = index === HUMAN
    const edge = human ? colour('wait') : index % 2 ? colour('primary-lift') : colour('primary')
    const built = card(texture(drawStage(stage.title, stage.lines, human ? 'A person decides' : stage.tag, human, colour)), edge)
    root.add(built.card)
    return built
  })
  const flat = new Quaternion().setFromEuler(new Euler(-1.02, 0, 0.5))
  const facing = new Quaternion().setFromEuler(new Euler(0, -0.3, 0))
  const resting = new Vector3()
  const front = new Vector3()

  return ({ at, opening, pointer }) => {
    const busy = Math.min(1, Math.max(0, at * 1.6))
    root.rotation.set(pointer.y * 0.08, pointer.x * 0.16 + (1 - opening) * 1.4, 0)
    plates.forEach(({ card: plate, shell, print }, index) => {
      const out = stackWeight(at, index, plates.length)
      const level = (plates.length - 1) / 2 - index
      resting.set(0.1, level * GAP * (0.55 + 0.45 * opening + 0.12 * busy), -1.5 * busy)
      front.set(-0.1, 0, 1.5)
      plate.position.lerpVectors(resting, front, out)
      // Swings out sideways so it never cuts through the plates above it.
      plate.position.x += Math.sin(out * Math.PI) * 1.1
      plate.quaternion.slerpQuaternions(flat, facing, out)
      const solid = 1 - 0.5 * busy * (1 - out)
      shell.opacity = solid
      print.opacity = solid
    })
  }
}
