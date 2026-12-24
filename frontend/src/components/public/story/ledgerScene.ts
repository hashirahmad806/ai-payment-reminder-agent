import { Color, Euler, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3, Group } from 'three'
import { COMPANIES } from '../publicData'
import { drawCard, drawMessage, loanFace } from './cardArt'
import { CARD_FACE, type SceneBuild } from './stage3d'
import { phase, storyState } from './timeline'

const WHEEL_RADIUS = 2.75
const WHEEL_CARDS = 11
const GATE_YAW = -0.5

const SAMPLES = COMPANIES.flatMap((company) => company.loans.map((loan) => ({ loan, currency: company.currency })))
const LATE = SAMPLES[0]

const MESSAGE = [
  'Hello Tariq Mehmood, this is a',
  'reminder from Indus Microfinance.',
  'Your payment of PKR 68,500 for',
  'invoice IMF-2041 was due on',
  '28 November 2026. Thank you.',
]

/** Home page: a wheel of loan cards; the late one becomes a message and waits at a gate. */
export const build: SceneBuild = ({ root, colour, faceShape, texture, face, card, keep }) => {
  const wheel = new Group()
  root.add(wheel)
  const others = Array.from({ length: WHEEL_CARDS - 1 }, (_, index) => {
    const sample = SAMPLES[1 + (index % (SAMPLES.length - 1))]
    const built = card(texture(drawCard(loanFace(sample.loan, sample.currency), colour)), index % 3 === 1 ? colour('primary') : colour('primary-deep'))
    wheel.add(built.card)
    return built
  })

  const lateFace = loanFace(LATE.loan, LATE.currency)
  const lateMap = texture(drawCard(lateFace, colour))
  const deliveredMap = texture(drawCard({ ...lateFace, status: 'Delivered', tone: 'primary' }, colour))
  const late = card(lateMap, colour('primary-lift'))
  const message = new Mesh(faceShape, face(texture(drawMessage(MESSAGE, 'Draft, not sent', colour))))
  message.rotation.y = Math.PI
  message.position.z = -CARD_FACE
  late.card.add(message)
  root.add(late.card)

  const waiting = new Color(colour('wait'))
  const passed = new Color(colour('primary-bright'))
  const gateMaterial = keep(new MeshStandardMaterial({ roughness: 0.25, metalness: 0.1, transparent: true }))
  const gate = new Mesh(keep(new TorusGeometry(1.75, 0.075, 24, 96)), gateMaterial)
  gate.rotation.y = GATE_YAW
  root.add(gate)
  const gateAxis = new Vector3(0, 0, 1).applyEuler(new Euler(0, GATE_YAW, 0))

  const onWheel = { at: new Vector3(), turn: new Quaternion() }
  const held = { at: new Vector3(), turn: new Quaternion() }
  const bend = new Euler()

  return ({ at, opening, pointer }) => {
    const s = storyState(at)
    const spin = -(1 - s.wheel) * 2.3 - (1 - opening) * 2.6
    const sway = 1 - s.lift
    root.rotation.set(pointer.y * 0.1 + 0.08 * sway, pointer.x * 0.16 - 0.5 * sway, 0.1 * sway)

    wheel.position.z = -WHEEL_RADIUS + 0.6 - s.recede * 5
    const solid = 1 - s.recede
    wheel.visible = solid > 0.01
    others.forEach(({ card: item, shell, print }, index) => {
      const angle = spin + ((index + 1) / WHEEL_CARDS) * Math.PI * 2
      item.position.set(0, Math.sin(angle) * WHEEL_RADIUS, Math.cos(angle) * WHEEL_RADIUS)
      item.rotation.x = -angle
      shell.opacity = solid
      print.opacity = solid
    })

    onWheel.at.set(0, Math.sin(spin) * WHEEL_RADIUS, Math.cos(spin) * WHEEL_RADIUS - WHEEL_RADIUS + 0.6)
    onWheel.turn.setFromEuler(bend.set(-spin, 0, 0))
    held.at.copy(gateAxis).multiplyScalar(1.25 * s.gate - 3.1 * s.pass)
    held.at.z += 1.5 * (1 - s.gate)
    held.turn.setFromEuler(bend.set(0, GATE_YAW * s.gate * (1 - 0.6 * s.pass) + s.flips * Math.PI, 0))
    late.card.position.lerpVectors(onWheel.at, held.at, s.lift)
    late.card.quaternion.slerpQuaternions(onWheel.turn, held.turn, s.lift)
    // Swapped while the front faces away, so the change is never seen.
    const print = at > 3 ? deliveredMap : lateMap
    if (late.print.map !== print) late.print.map = print

    gate.visible = s.gate > 0.01
    gate.scale.setScalar(0.55 + 0.45 * s.gate)
    gateMaterial.opacity = s.gate
    gateMaterial.color.lerpColors(waiting, passed, s.approved)
    gateMaterial.emissive.copy(gateMaterial.color)
    // A short glow as the approval lands.
    gateMaterial.emissiveIntensity = 0.45 + 0.9 * (phase(at, 3.1, 3.25) - phase(at, 3.3, 3.7))
  }
}
