import {
  AmbientLight, CanvasTexture, Color, DirectionalLight, ExtrudeGeometry, Group, MathUtils, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Quaternion, Scene, Shape, ShapeGeometry, SRGBColorSpace,
  TorusGeometry, Vector3, WebGLRenderer, Euler, type Material,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { COMPANIES } from '../publicData'
import { drawCard, drawMessage, loanFace, readPalette, type CardFace } from './cardArt'
import { phase, storyState } from './timeline'

const CARD_WIDTH = 2.4
const CARD_HEIGHT = 1.5
const CARD_DEPTH = 0.07
const WHEEL_RADIUS = 2.75
const WHEEL_CARDS = 11
const MAX_PIXEL_RATIO = 1.75
const INTRO_SECONDS = 1.5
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

function roundedCard() {
  const [w, h, r] = [CARD_WIDTH / 2, CARD_HEIGHT / 2, 0.14]
  const shape = new Shape()
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const body = new ExtrudeGeometry(shape, { depth: CARD_DEPTH, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 10 })
  body.translate(0, 0, -CARD_DEPTH / 2)
  const face = new ShapeGeometry(shape, 10)
  const at = face.getAttribute('position')
  const uv = face.getAttribute('uv')
  for (let i = 0; i < at.count; i += 1) uv.setXY(i, at.getX(i) / CARD_WIDTH + 0.5, at.getY(i) / CARD_HEIGHT + 0.5)
  return { body, face }
}

export interface LedgerScene {
  setStory: (at: number) => void
  setPointer: (x: number, y: number) => void
  setVisible: (visible: boolean) => void
  dispose: () => void
}

/**
 * The 3D loan book. It draws a frame only while something is still moving, so a
 * visitor who stops to read costs no graphics work.
 */
export function createLedgerScene(canvas: HTMLCanvasElement, onLost: () => void): LedgerScene {
  const colour = readPalette()
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))

  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 40)
  camera.position.z = 9.4
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.38
  const key = new DirectionalLight(colour('surface'), 1.35)
  key.position.set(-3, 5, 7)
  const rim = new DirectionalLight(colour('primary-lift'), 2.4)
  rim.position.set(5, -2, -4)
  scene.add(key, rim, new AmbientLight(colour('surface'), 0.35))

  const root = new Group()
  scene.add(root)
  const { body, face } = roundedCard()
  const ring = new TorusGeometry(1.75, 0.075, 24, 96)
  const materials: Material[] = []
  const textures: CanvasTexture[] = []

  function texture(art: HTMLCanvasElement) {
    const made = new CanvasTexture(art)
    made.colorSpace = SRGBColorSpace
    made.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    textures.push(made)
    return made
  }
  function faceMaterial(map: CanvasTexture) {
    const made = new MeshStandardMaterial({ map, roughness: 0.85, transparent: true })
    materials.push(made)
    return made
  }
  function buildCard(front: CanvasTexture, edge: string) {
    const card = new Group()
    const shell = new MeshPhysicalMaterial({ color: edge, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.25, transparent: true })
    materials.push(shell)
    const print = new Mesh(face, faceMaterial(front))
    print.position.z = CARD_DEPTH / 2 + 0.024
    card.add(new Mesh(body, shell), print)
    return { card, shell, print }
  }

  const wheel = new Group()
  root.add(wheel)
  const others = Array.from({ length: WHEEL_CARDS - 1 }, (_, index) => {
    const sample = SAMPLES[1 + (index % (SAMPLES.length - 1))]
    const built = buildCard(texture(drawCard(loanFace(sample.loan, sample.currency), colour)), index % 3 === 1 ? colour('primary') : colour('primary-deep'))
    wheel.add(built.card)
    return built
  })

  const lateFace = loanFace(LATE.loan, LATE.currency)
  const deliveredFace: CardFace = { ...lateFace, status: 'Delivered', tone: 'primary' }
  const lateMap = texture(drawCard(lateFace, colour))
  const deliveredMap = texture(drawCard(deliveredFace, colour))
  const late = buildCard(lateMap, colour('primary-lift'))
  const lateFront = late.print.material as MeshStandardMaterial
  const message = new Mesh(face, faceMaterial(texture(drawMessage(MESSAGE, 'Draft, not sent', colour))))
  message.rotation.y = Math.PI
  message.position.z = -(CARD_DEPTH / 2 + 0.024)
  late.card.add(message)
  root.add(late.card)

  const waiting = new Color(colour('wait'))
  const passed = new Color(colour('primary-bright'))
  const gateMaterial = new MeshStandardMaterial({ roughness: 0.25, metalness: 0.1, transparent: true, emissiveIntensity: 0.55 })
  materials.push(gateMaterial)
  const gate = new Mesh(ring, gateMaterial)
  gate.rotation.y = GATE_YAW
  root.add(gate)
  const gateAxis = new Vector3(0, 0, 1).applyEuler(new Euler(0, GATE_YAW, 0))

  let goal = 0
  let story = 0
  let intro = 0
  let visible = false
  let frame = 0
  let last = 0
  let wide = true
  let gone = false
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 }
  const onWheel = { at: new Vector3(), turn: new Quaternion() }
  const held = { at: new Vector3(), turn: new Quaternion() }
  const bend = new Euler()

  function pose() {
    const s = storyState(story)
    const opening = 1 - (1 - intro) ** 4
    const spin = -(1 - s.wheel) * 2.3 - (1 - opening) * 2.6
    const sway = 1 - s.lift

    // On phones the scene sits above the text; on wide screens, beside it.
    root.position.set(wide ? 2.05 : 0, wide ? 0 : 1.18, 0)
    root.scale.setScalar((wide ? 1 : 0.6) * (0.72 + 0.28 * opening))
    root.rotation.set(pointer.y * 0.1 + 0.08 * sway, pointer.x * 0.16 - 0.5 * sway, 0.1 * sway)

    wheel.position.z = -WHEEL_RADIUS + 0.6 - s.recede * 5
    const solid = 1 - s.recede
    wheel.visible = solid > 0.01
    others.forEach(({ card, shell, print }, index) => {
      const angle = spin + ((index + 1) / WHEEL_CARDS) * Math.PI * 2
      card.position.set(0, Math.sin(angle) * WHEEL_RADIUS, Math.cos(angle) * WHEEL_RADIUS)
      card.rotation.x = -angle
      shell.opacity = solid
      ;(print.material as MeshStandardMaterial).opacity = solid
    })

    onWheel.at.set(0, Math.sin(spin) * WHEEL_RADIUS, Math.cos(spin) * WHEEL_RADIUS - WHEEL_RADIUS + 0.6)
    onWheel.turn.setFromEuler(bend.set(-spin, 0, 0))
    held.at.copy(gateAxis).multiplyScalar(1.25 * s.gate - 3.1 * s.pass)
    held.at.z += 1.5 * (1 - s.gate)
    held.turn.setFromEuler(bend.set(0, GATE_YAW * s.gate * (1 - 0.6 * s.pass) + s.flips * Math.PI, 0))
    late.card.position.lerpVectors(onWheel.at, held.at, s.lift)
    late.card.quaternion.slerpQuaternions(onWheel.turn, held.turn, s.lift)
    // Swapped while the front faces away, so the change is never seen.
    const print = story > 3 ? deliveredMap : lateMap
    if (lateFront.map !== print) lateFront.map = print

    gate.visible = s.gate > 0.01
    gate.scale.setScalar(0.55 + 0.45 * s.gate)
    gateMaterial.opacity = s.gate
    gateMaterial.color.lerpColors(waiting, passed, s.approved)
    gateMaterial.emissive.copy(gateMaterial.color)
    // A short glow as the approval lands.
    gateMaterial.emissiveIntensity = 0.45 + 0.9 * (phase(story, 3.1, 3.25) - phase(story, 3.3, 3.7))
  }

  function draw(now: number) {
    frame = 0
    if (!visible || gone) return
    const step = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
    last = now
    intro = Math.min(1, intro + step / INTRO_SECONDS)
    story = MathUtils.damp(story, goal, 7, step)
    pointer.x = MathUtils.damp(pointer.x, pointer.toX, 4, step)
    pointer.y = MathUtils.damp(pointer.y, pointer.toY, 4, step)
    if (Math.abs(story - goal) < 0.0008) story = goal
    pose()
    renderer.render(scene, camera)
    const moving = intro < 1 || story !== goal || Math.abs(pointer.x - pointer.toX) + Math.abs(pointer.y - pointer.toY) > 0.002
    if (moving) request()
    else last = 0
  }
  function request() {
    if (!frame && visible && !gone) frame = requestAnimationFrame(draw)
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    wide = clientWidth >= 1024
    request()
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  resize()
  canvas.addEventListener('webglcontextlost', onLost)

  return {
    setStory(at) {
      goal = at
      request()
    },
    setPointer(x, y) {
      pointer.toX = x
      pointer.toY = y
      request()
    },
    setVisible(next) {
      visible = next
      if (next) request()
      else last = 0
    },
    dispose() {
      gone = true
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', onLost)
      sizes.disconnect()
      for (const item of [body, face, ring, environment, pmrem, ...materials, ...textures]) item.dispose()
      room.dispose()
      renderer.dispose()
    },
  }
}
