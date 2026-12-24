import { describe, expect, it } from 'vitest'
import tokens from './tokens.css?raw'

const sheets = import.meta.glob<string>(['./design.css', './site.css', './story.css', './sections.css', './workspace.css'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
// The pages the app shows. Older pages kept in the repository are not routed.
const markup = import.meta.glob<string>(
  ['../App.tsx', '../components/{auth,public,ui,workspace}/*.tsx', '../layouts/*.tsx', '../pages/{auth,public,workspace}/*.tsx', '../pages/WorkspacesPage.tsx', '!../**/*.test.tsx'],
  { query: '?raw', import: 'default', eager: true },
)

const colour = (name: string) => {
  const value = new RegExp(`--color-${name}: (#[0-9a-f]{6});`, 'i').exec(tokens)?.[1]
  if (!value) throw new Error(`No solid colour token called ${name}`)
  return value
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(one: string, two: string) {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

const onLight = (text: string) => ['surface', 'canvas', 'surface-subtle', 'surface-hover'].map((back) => [text, back, 4.5] as const)
const onDark = (text: string) => ['obsidian', 'obsidian-panel', 'obsidian-card'].map((back) => [text, back, 4.5] as const)

describe('colour theme (WCAG AA)', () => {
  it('measures contrast correctly', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 1)
  })

  it.each([
    ...['ink', 'ink-secondary', 'ink-muted', 'primary-strong'].flatMap(onLight),
    ...['on-dark', 'on-dark-secondary', 'on-dark-muted', 'on-dark-subtle'].flatMap(onDark),
    ['wait', 'obsidian', 4.5],
    ['on-primary', 'primary-strong', 4.5],
    ['on-primary', 'primary-strong-hover', 4.5],
    ['on-primary', 'danger', 4.5],
    ['primary-ink', 'primary-soft', 4.5],
    ['danger-ink', 'danger-soft', 4.5],
    ['warning-ink', 'warning-soft', 4.5],
    ['info-ink', 'info-soft', 4.5],
    ['ink', 'chat-sent', 4.5],
    // Large headings, icons and borders need less.
    ['primary', 'surface', 3],
    ['primary', 'canvas', 3],
  ] as const)('%s is readable on %s', (text, back, least) => {
    expect(contrast(colour(text), colour(back))).toBeGreaterThanOrEqual(least)
  })
})

describe('stylesheets keep to the design system', () => {
  const rules = Object.entries(sheets).flatMap(([file, css]) =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({ where: `${file} ${rule[1].trim().split('\n').at(-1)}`, body: rule[2] })),
  )

  it('reads all four stylesheets', () => {
    expect(rules.length).toBeGreaterThan(400)
  })

  it('takes every fixed text size from the type scale', () => {
    const odd = rules.filter(({ body }) => {
      const size = /font-size: ([^;]+);/.exec(body)?.[1]
      return size && !/^(var\(--type-|clamp\(|[\d.]+em)/.test(size) && size !== '44px'
    })
    expect(odd.map((rule) => rule.where)).toEqual([])
  })

  it('has no text smaller than 12px', () => {
    for (const [, size] of tokens.matchAll(/--type-[a-z0-9]+: (\d+)px/g)) expect(Number(size)).toBeGreaterThanOrEqual(12)
    const small = Object.entries(markup).filter(([, code]) => /text-\[(\d|1[01])(\.\d+)?px\]/.test(code))
    expect(small.map(([file]) => file)).toEqual([])
  })

  it('never puts white text on the lighter brand emerald', () => {
    const faint = rules.filter(({ body }) => /background: var\(--color-primary\)/.test(body) && /(?<![-\w])color: (var\(--color-on-primary\)|#fff)/.test(body))
    expect(faint.map((rule) => rule.where)).toEqual([])
  })

  it('does not animate layout properties, which makes motion stutter', () => {
    const costly = rules.filter(({ body }) => /transition[^;]*\b(all|width|height|top|left|margin|padding)\b/.test(body))
    expect(costly.map((rule) => rule.where)).toEqual([])
  })
})
