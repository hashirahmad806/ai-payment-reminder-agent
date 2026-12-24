import {
  AmbientLight, CanvasTexture, DirectionalLight, ExtrudeGeometry, Group, MathUtils, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Scene, Shape, ShapeGeometry, SRGBColorSpace, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { readPalette, type Palette } from './cardArt'

const CARD_WIDTH = 2.4
const CARD_HEIGHT = 1.5
const CARD_DEPTH = 0.07
export const CARD_FACE = CARD_DEPTH / 2 + 0.024
const MAX_PIXEL_RATIO = 1.75
const INTRO_SECONDS = 1.5

export interface Pose {
  /** Screens scrolled since the scene began. */
  at: number
  /** Which item the visitor picked, easing between whole numbers. */
  pick: number
  /** 0 to 1 while the scene opens. */
  opening: number
  pointer: { x: number; y: number }
  wide: boolean
}

export interface Card {
  card: Group
  shell: MeshPhysicalMaterial
  print: MeshStandardMaterial
}

export interface Kit {
  root: Group
  colour: Palette
  faceShape: ShapeGeometry
  texture: (art: HTMLCanvasElement) => CanvasTexture
  face: (map: CanvasTexture) => MeshStandardMaterial
  card: (front: CanvasTexture, edge: string) => Card
  /** Frees the item when the scene is taken down. */
  keep: <T extends { dispose: () => void }>(item: T) => T
}

export type SceneBuild = (kit: Kit) => (pose: Pose) => void

export interface LiveScene {
  setStory: (at: number) => void
  setPick: (pick: number) => void
  setPointer: (x: number, y: number) => void
  setVisible: (visible: boolean) => void
  dispose: () => void
}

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

/**
 * Runs one 3D scene. It draws a frame only while something is still moving, so a
 * visitor who stops to read costs no graphics work.
 */
export function createStage(canvas: HTMLCanvasElement, build: SceneBuild, onLost: () => void): LiveScene {
  const colour = readPalette()
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
  const kept: { dispose: () => void }[] = []
  function keep<T extends { dispose: () => void }>(item: T) {
    kept.push(item)
    return item
  }

  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 40)
  camera.position.z = 9.4
  const pmrem = keep(new PMREMGenerator(renderer))
  const environment = keep(pmrem.fromScene(keep(new RoomEnvironment()), 0.04))
  scene.environment = environment.texture
  scene.environmentIntensity = 0.38
  const key = new DirectionalLight(colour('surface'), 1.35)
  key.position.set(-3, 5, 7)
  const rim = new DirectionalLight(colour('primary-lift'), 2.4)
  rim.position.set(5, -2, -4)
  scene.add(key, rim, new AmbientLight(colour('surface'), 0.35))

  const frameGroup = new Group()
  const root = new Group()
  frameGroup.add(root)
  scene.add(frameGroup)
  const shapes = roundedCard()
  keep(shapes.body)
  keep(shapes.face)

  function texture(art: HTMLCanvasElement) {
    const made = keep(new CanvasTexture(art))
    made.colorSpace = SRGBColorSpace
    made.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return made
  }
  const face = (map: CanvasTexture) => keep(new MeshStandardMaterial({ map, roughness: 0.85, transparent: true }))
  function card(front: CanvasTexture, edge: string): Card {
    const group = new Group()
    const shell = keep(new MeshPhysicalMaterial({ color: edge, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.25, transparent: true }))
    const print = face(front)
    const front3d = new Mesh(shapes.face, print)
    front3d.position.z = CARD_FACE
    group.add(new Mesh(shapes.body, shell), front3d)
    return { card: group, shell, print }
  }
  const pose = build({ root, colour, faceShape: shapes.face, texture, face, card, keep })

  let goal = 0
  let story = 0
  let pickGoal: number | null = null
  let pick = 0
  let intro = 0
  let visible = false
  let frame = 0
  let last = 0
  let wide = true
  let gone = false
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 }

  function draw(now: number) {
    frame = 0
    if (!visible || gone) return
    const step = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
    last = now
    const pickTo = pickGoal ?? 0
    intro = Math.min(1, intro + step / INTRO_SECONDS)
    story = MathUtils.damp(story, goal, 7, step)
    pick = MathUtils.damp(pick, pickTo, 6, step)
    pointer.x = MathUtils.damp(pointer.x, pointer.toX, 4, step)
    pointer.y = MathUtils.damp(pointer.y, pointer.toY, 4, step)
    if (Math.abs(story - goal) < 0.0008) story = goal
    if (Math.abs(pick - pickTo) < 0.0008) pick = pickTo
    const opening = 1 - (1 - intro) ** 4
    // On phones the scene sits above the text; on wide screens, beside it.
    frameGroup.position.set(wide ? 2.05 : 0, wide ? 0 : 1.18, 0)
    frameGroup.scale.setScalar((wide ? 1 : 0.6) * (0.72 + 0.28 * opening))
    pose({ at: story, pick, opening, pointer, wide })
    renderer.render(scene, camera)
    const moving = intro < 1 || story !== goal || pick !== pickTo || Math.abs(pointer.x - pointer.toX) + Math.abs(pointer.y - pointer.toY) > 0.002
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
    setPick(next) {
      if (pickGoal === null) pick = next
      pickGoal = next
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
      for (const item of kept.reverse()) item.dispose()
      renderer.dispose()
    },
  }
}
