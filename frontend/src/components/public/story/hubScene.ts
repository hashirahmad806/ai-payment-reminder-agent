import { CylinderGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three'
import { MARQUEE } from '../publicData'
import { drawTile } from './cardArt'
import type { SceneBuild } from './stage3d'

const UP = new Vector3(0, 1, 0)

/** Integrations: every service is joined to PayPulse. Planned ones are see-through and carry nothing yet. */
export const build: SceneBuild = ({ root, colour, texture, card, keep }) => {
  const centre = card(texture(drawTile('PayPulse', 'You approve every send', true, colour)), colour('primary-lift'))
  centre.card.scale.setScalar(0.54)
  centre.card.position.z = 0.5
  root.add(centre.card)

  const rod = keep(new CylinderGeometry(0.014, 0.014, 1, 8))
  const drop = keep(new SphereGeometry(0.06, 16, 12))
  const live = keep(new MeshStandardMaterial({ color: colour('primary-bright'), emissive: colour('primary-bright'), emissiveIntensity: 0.7 }))
  const idle = keep(new MeshStandardMaterial({ color: colour('on-dark-subtle'), transparent: true, opacity: 0.3 }))
  const tiles = MARQUEE.map((service, index) => {
    const planned = 'planned' in service
    const built = card(texture(drawTile(service.name, planned ? 'Planned' : 'Available', false, colour)), planned ? colour('primary-deep') : colour('primary'))
    built.card.scale.setScalar(0.37)
    built.shell.opacity = planned ? 0.5 : 1
    built.print.opacity = planned ? 0.6 : 1
    const link = new Mesh(rod, planned ? idle : live)
    const bead = new Mesh(drop, live)
    bead.visible = !planned
    root.add(built.card, link, bead)
    return { ...built, link, bead, angle: (index / MARQUEE.length) * Math.PI * 2 }
  })
  const end = new Vector3()

  return ({ at, opening, pointer }) => {
    root.rotation.set(pointer.y * 0.12 + 0.06, pointer.x * 0.2 - 0.28, 0)
    const turn = (1 - opening) * -2.2 + at * 1.5
    tiles.forEach(({ card: tile, link, bead, angle }, index) => {
      const a = angle + turn
      const reach = 0.4 + 0.6 * opening
      end.set(Math.cos(a) * 1.95 * reach, Math.sin(a) * 2.05 * reach, Math.sin(a * 2) * 0.4 - 0.2)
      tile.position.copy(end)
      tile.rotation.set(-Math.sin(a) * 0.16, Math.cos(a) * 0.22, 0)
      link.position.copy(end).multiplyScalar(0.5)
      link.scale.y = end.length()
      link.quaternion.setFromUnitVectors(UP, end.clone().normalize())
      bead.position.copy(end).multiplyScalar(0.35 + 0.5 * ((opening * 0.6 + at * 2.2 + index * 0.37) % 1))
    })
  }
}
