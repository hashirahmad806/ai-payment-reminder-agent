import type { SampleLoan } from '../publicData'

export type Palette = (name: string) => string

/** Reads the theme once, so the 3D scene always uses the same colours as the page. */
export function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement)
  return (name) => styles.getPropertyValue(`--color-${name}`).trim()
}

const WIDTH = 960
const HEIGHT = 600
const PAD = 64
const HEADING = '"Bricolage Grotesque", system-ui, sans-serif'
const BODY = '"IBM Plex Sans", system-ui, sans-serif'
const MONO = '"JetBrains Mono", monospace'

export interface CardFace {
  title: string
  detail: string
  amount: string
  date: string
  status: string
  tone: 'danger' | 'warning' | 'info' | 'primary'
}

function blank(colour: string) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')!
  pen.fillStyle = colour
  pen.fillRect(0, 0, WIDTH, HEIGHT)
  pen.textBaseline = 'alphabetic'
  return { canvas, pen }
}

function pill(pen: CanvasRenderingContext2D, text: string, x: number, y: number, back: string, ink: string) {
  pen.font = `600 34px ${BODY}`
  const width = pen.measureText(text).width + 52
  pen.fillStyle = back
  pen.beginPath()
  pen.roundRect(x, y, width, 64, 32)
  pen.fill()
  pen.fillStyle = ink
  pen.fillText(text, x + 26, y + 44)
}

export function drawCard(face: CardFace, colour: Palette) {
  const { canvas, pen } = blank(colour('surface'))
  pen.fillStyle = colour('ink')
  pen.font = `700 62px ${HEADING}`
  pen.fillText(face.title, PAD, 132, WIDTH - PAD * 2)
  pen.fillStyle = colour('ink-muted')
  pen.font = `500 36px ${MONO}`
  pen.fillText(face.detail, PAD, 192)
  pen.fillStyle = colour('ink')
  pen.font = `700 92px ${MONO}`
  pen.fillText(face.amount, PAD, 386, WIDTH - PAD * 2)
  pen.fillStyle = colour('border')
  pen.fillRect(PAD, 440, WIDTH - PAD * 2, 3)
  pen.fillStyle = colour('ink-secondary')
  pen.font = `500 34px ${BODY}`
  pen.textAlign = 'right'
  pen.fillText(face.date, WIDTH - PAD, 525)
  pen.textAlign = 'left'
  pill(pen, face.status, PAD, 480, colour(`${face.tone}-soft`), colour(`${face.tone}-ink`))
  return canvas
}

export function drawMessage(lines: readonly string[], heading: string, colour: Palette) {
  const { canvas, pen } = blank(colour('chat-canvas'))
  pen.fillStyle = colour('primary-ink')
  pen.font = `700 40px ${HEADING}`
  pen.fillText(heading, PAD, 96)
  pen.fillStyle = colour('chat-sent')
  pen.beginPath()
  pen.roundRect(PAD - 16, 130, WIDTH - PAD * 2 + 32, 410, 32)
  pen.fill()
  pen.fillStyle = colour('ink')
  pen.font = `500 40px ${BODY}`
  lines.forEach((line, index) => pen.fillText(line, PAD + 18, 200 + index * 62, WIDTH - PAD * 2 - 36))
  return canvas
}

export function loanFace(loan: SampleLoan, currency: string): CardFace {
  const status = loan.bucket === 'overdue' ? `${loan.days} days late` : loan.bucket === 'due_today' ? 'Due today' : `Due in ${loan.days} days`
  const tone = loan.bucket === 'overdue' ? 'danger' : loan.bucket === 'due_today' ? 'warning' : 'info'
  return { title: loan.borrower, detail: loan.invoice, amount: `${currency} ${loan.amount.toLocaleString('en-US')}`, date: loan.due, status, tone }
}

export function drawStage(title: string, lines: readonly string[], tag: string, human: boolean, colour: Palette) {
  const { canvas, pen } = blank(colour('surface'))
  pen.fillStyle = colour('ink')
  pen.font = `700 60px ${HEADING}`
  pen.fillText(title, PAD, 128, WIDTH - PAD * 2)
  pen.fillStyle = colour('ink-secondary')
  pen.font = `500 32px ${MONO}`
  lines.forEach((line, index) => pen.fillText(line, PAD, 212 + index * 52, WIDTH - PAD * 2))
  pill(pen, tag, PAD, 490, colour(human ? 'warning-soft' : 'primary-soft'), colour(human ? 'warning-ink' : 'primary-ink'))
  return canvas
}

export function drawTile(name: string, note: string, dark: boolean, colour: Palette) {
  const { canvas, pen } = blank(colour(dark ? 'obsidian-panel' : 'surface'))
  pen.textAlign = 'center'
  pen.fillStyle = colour(dark ? 'on-dark' : 'ink')
  pen.font = `800 ${dark ? 150 : 118}px ${HEADING}`
  pen.fillText(name, WIDTH / 2, 310, WIDTH - PAD * 2)
  pen.fillStyle = colour(dark ? 'primary-lift' : 'ink-muted')
  pen.font = `600 ${dark ? 58 : 66}px ${BODY}`
  pen.fillText(note, WIDTH / 2, 430, WIDTH - PAD * 2)
  return canvas
}
