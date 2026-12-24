import type { ReactNode } from 'react'
import { StatusBadge } from './ui/Badge'

interface MarkdownMessageProps {
  content: string
  streaming?: boolean
}

type Alignment = 'left' | 'center' | 'right'

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'blockquote'; text: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; alignments: Alignment[]; rows: string[][] }

const STATUS_ALIASES: Record<string, string> = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
  sent: 'sent',
  mock_sent: 'mock_sent',
  'mock sent': 'mock_sent',
  failed: 'failed',
  overdue: 'overdue',
  due_today: 'due_today',
  'due today': 'due_today',
  upcoming: 'upcoming',
  paid: 'paid',
}

function cleanSpaces(text: string): string {
  return text.replace(/[\u00A0\u202F]/g, ' ')
}

function splitTableRow(line: string): string[] {
  const trimmed = cleanSpaces(line).trim()
  const withoutOuter = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  return withoutOuter.split('|').map((cell) => cell.trim())
}

function isSeparatorLine(line: string): boolean {
  const trimmed = cleanSpaces(line).trim()
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false
  const cells = splitTableRow(trimmed)
  return cells.length >= 2 && cells.every((cell) => /^:?-{2,}:?$/.test(cell))
}

function parseAlignments(separatorLine: string, headers: string[]): Alignment[] {
  const sepCells = splitTableRow(separatorLine)
  return headers.map((header, idx) => {
    const marker = sepCells[idx] || ''
    if (marker.startsWith(':') && marker.endsWith(':')) return 'center'
    if (marker.endsWith(':')) return 'right'
    if (marker.startsWith(':')) return 'left'
    if (/\b(amount|pkr|total|balance|count)\b/i.test(header)) return 'right'
    return 'left'
  })
}

function parseBlocks(raw: string): Block[] {
  const lines = cleanSpaces(raw).replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') })
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      i += 1
      continue
    }

    // Markdown table (Header row + separator line)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed)
      const alignments = parseAlignments(lines[i + 1], headers)
      i += 2
      const rows: string[][] = []
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim()
        if (!rowTrimmed || !rowTrimmed.includes('|')) break
        const cells = splitTableRow(rowTrimmed)
        while (cells.length < headers.length) cells.push('—')
        rows.push(cells.slice(0, headers.length))
        i += 1
      }
      blocks.push({ type: 'table', headers, alignments, rows })
      continue
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2],
      })
      i += 1
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join('\n') })
      continue
    }

    // Unordered list
    if (/^([*\-•])\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^([*\-•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([*\-•])\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    // Paragraph (stop cleanly on next structural block)
    const paraLines: string[] = []
    while (i < lines.length) {
      const curr = lines[i]
      const currTrim = curr.trim()
      if (
        !currTrim ||
        currTrim.startsWith('```') ||
        currTrim.startsWith('#') ||
        currTrim.startsWith('>') ||
        /^([*\-•]|\d+\.)\s+/.test(currTrim) ||
        (currTrim.includes('|') &&
          i + 1 < lines.length &&
          isSeparatorLine(lines[i + 1]))
      ) {
        break
      }
      paraLines.push(currTrim)
      i += 1
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') })
    } else {
      i += 1
    }
  }

  return blocks
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-mono text-[12px] text-[var(--color-ink)]"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-[var(--color-ink)]">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic text-[var(--color-ink-secondary)]">
          {token.slice(1, -1)}
        </em>,
      )
    }
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

function renderTableCell(rawCell: string, header: string): ReactNode {
  const stripped = rawCell.replace(/^[*_`]+|[*_`]+$/g, '').trim()
  const statusKey = STATUS_ALIASES[stripped.toLowerCase()]
  if (statusKey) {
    return <StatusBadge status={statusKey} />
  }

  const looksNumericOrId =
    /^(PKR|INV-|C\d{3}|P\d{3}|#\d+|\+?92\s?3|03\d{2}|\d{4}-\d{2}-\d{2})/i.test(stripped) ||
    /\b(id|phone|invoice|amount|pkr|due|sent)\b/i.test(header)

  if (looksNumericOrId && stripped !== '—' && stripped !== '-') {
    return (
      <span className="font-mono text-xs tabular-nums text-[var(--color-ink)]">
        {renderInline(rawCell)}
      </span>
    )
  }

  return renderInline(rawCell)
}

export function MarkdownMessage({ content, streaming = false }: MarkdownMessageProps) {
  const blocks = parseBlocks(content)

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--color-ink)]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-base font-bold'
              : block.level === 2
                ? 'text-[15px] font-bold'
                : 'text-sm font-semibold'
          return (
            <h3 key={idx} className={`${sizeClass} text-[var(--color-ink)] tracking-tight pt-1`}>
              {renderInline(block.text)}
            </h3>
          )
        }

        if (block.type === 'paragraph') {
          return (
            <p key={idx} className="text-[var(--color-ink)] leading-relaxed">
              {renderInline(block.text)}
            </p>
          )
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-4">
              {block.items.map((item, itemIdx) => (
                <li
                  key={itemIdx}
                  className="relative pl-3 text-[var(--color-ink)] before:content-[''] before:absolute before:left-0 before:top-[0.6em] before:w-1.5 before:h-1.5 before:rounded-full before:bg-[var(--color-primary)]"
                >
                  {renderInline(item)}
                </li>
              ))}
            </ul>
          )
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1.5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1 text-[var(--color-ink)]">
                  {renderInline(item)}
                </li>
              ))}
            </ol>
          )
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 px-3.5 py-2 rounded-r-lg text-xs text-[var(--color-ink-secondary)]"
            >
              {renderInline(block.text)}
            </blockquote>
          )
        }

        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"
            >
              <code>{block.code}</code>
            </pre>
          )
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="border-[var(--color-border)]" />
        }

        return (
          <div
            key={idx}
            className="my-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)] text-[length:var(--type-xs)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                  {block.headers.map((header, hIdx) => {
                    const alignClass =
                      block.alignments[hIdx] === 'right'
                        ? 'text-right'
                        : block.alignments[hIdx] === 'center'
                          ? 'text-center'
                          : 'text-left'
                    return (
                      <th
                        key={hIdx}
                        className={`py-2.5 px-3.5 whitespace-nowrap ${alignClass}`}
                      >
                        {header}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {block.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-[var(--color-surface-subtle)]/50 transition-colors"
                  >
                    {row.map((cell, cIdx) => {
                      const alignClass =
                        block.alignments[cIdx] === 'right'
                          ? 'text-right'
                          : block.alignments[cIdx] === 'center'
                            ? 'text-center'
                            : 'text-left'
                      const isPreviewCol = /message|preview|note|draft/i.test(
                        block.headers[cIdx] || '',
                      )
                      return (
                        <td
                          key={cIdx}
                          className={[
                            'py-2.5 px-3.5 align-top',
                            alignClass,
                            isPreviewCol ? 'min-w-[220px] max-w-sm text-[var(--color-ink-secondary)]' : 'whitespace-nowrap',
                          ].join(' ')}
                        >
                          {renderTableCell(cell, block.headers[cIdx] || '')}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}

      {streaming && (
        <span
          className="inline-block w-2 h-4 ml-1 align-middle rounded-xs bg-[var(--color-primary)] animate-pulse"
          aria-label="Streaming response"
        />
      )}
    </div>
  )
}
