export type LegalInlineToken = {
  href?: string
  text: string
  type: 'link' | 'strong' | 'text'
}

export type LegalContentBlock = {
  content?: LegalInlineToken[]
  items?: LegalInlineToken[][]
  meta?: boolean
  type: 'ordered-list' | 'paragraph' | 'unordered-list'
}

export type LegalSection = {
  blocks: LegalContentBlock[]
  id: string
  title: string
}

export type LegalDocument = {
  sections: LegalSection[]
  title: string
}

const HEADING_PATTERN = /^#\s+(.+)$/
const UNORDERED_LIST_PATTERN = /^-\s+(.+)$/
const ORDERED_LIST_PATTERN = /^\d+\.\s+(.+)$/
const CJK_PATTERN = /[\u3400-\u9fff]/

function cleanMarkdownText(value: string) {
  return value
    .replace(/\\([\\`*{}\[\]()#+\-.!&])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanHeadingText(value: string) {
  return cleanMarkdownText(value).replace(/^\*\*([\s\S]+)\*\*$/, '$1').trim()
}

function slugify(value: string) {
  return cleanHeadingText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section'
}

function parseInline(value: string): LegalInlineToken[] {
  const source = cleanMarkdownText(value)
  const tokens: LegalInlineToken[] = []
  const pattern = /\[([^\]]+)]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*/g
  let cursor = 0
  let match = pattern.exec(source)

  while (match) {
    if (match.index > cursor) {
      tokens.push({ type: 'text', text: source.slice(cursor, match.index) })
    }

    if (match[1] && match[2]) {
      tokens.push({ type: 'link', text: cleanMarkdownText(match[1]), href: match[2] })
    } else if (match[3]) {
      tokens.push({ type: 'strong', text: cleanMarkdownText(match[3]) })
    }

    cursor = pattern.lastIndex
    match = pattern.exec(source)
  }

  if (cursor < source.length) {
    tokens.push({ type: 'text', text: source.slice(cursor) })
  }

  return tokens.length ? tokens : [{ type: 'text', text: source }]
}

function parseBlocks(lines: string[]): LegalContentBlock[] {
  const blocks: LegalContentBlock[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]?.trim() || ''
    if (!line || /^#{2,6}\s*/.test(line)) {
      index += 1
      continue
    }

    const unorderedMatch = line.match(UNORDERED_LIST_PATTERN)
    const orderedMatch = line.match(ORDERED_LIST_PATTERN)
    if (unorderedMatch || orderedMatch) {
      const listType = unorderedMatch ? 'unordered-list' : 'ordered-list'
      const listPattern = unorderedMatch ? UNORDERED_LIST_PATTERN : ORDERED_LIST_PATTERN
      const items: LegalInlineToken[][] = []

      while (index < lines.length) {
        const candidate = lines[index]?.trim() || ''
        if (!candidate) {
          index += 1
          continue
        }

        const itemMatch = candidate.match(listPattern)
        if (!itemMatch) break
        items.push(parseInline(itemMatch[1] || ''))
        index += 1
      }

      blocks.push({ type: listType, items })
      continue
    }

    const paragraphLines = [line]
    index += 1
    while (index < lines.length) {
      const candidate = lines[index]?.trim() || ''
      if (!candidate || HEADING_PATTERN.test(candidate) || UNORDERED_LIST_PATTERN.test(candidate) || ORDERED_LIST_PATTERN.test(candidate)) break
      if (!/^#{2,6}\s*/.test(candidate)) paragraphLines.push(candidate)
      index += 1
    }

    const paragraph = paragraphLines.join(' ')
    blocks.push({
      type: 'paragraph',
      content: parseInline(paragraph),
      meta: /^\*\*?DATE LAST MODIFIED:/i.test(paragraph) || /^DATE LAST MODIFIED:/i.test(cleanMarkdownText(paragraph)),
    })
  }

  return blocks
}

export function parseLegalMarkdown(markdown: string): LegalDocument | null {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const headingIndexes = lines
    .map((line, index) => ({ index, match: line.trim().match(HEADING_PATTERN) }))
    .filter(item => item.match)

  const englishStart = headingIndexes.find(item => {
    const title = cleanHeadingText(item.match?.[1] || '')
    return title && !CJK_PATTERN.test(title)
  })
  if (!englishStart?.match) return null

  const englishEnd = headingIndexes.find(item => {
    if (item.index <= englishStart.index) return false
    return CJK_PATTERN.test(cleanHeadingText(item.match?.[1] || ''))
  })?.index ?? lines.length

  const englishLines = lines.slice(englishStart.index, englishEnd)
  const sectionStarts = englishLines
    .map((line, index) => ({ index, match: line.trim().match(HEADING_PATTERN) }))
    .filter(item => item.match)

  const usedIds = new Map<string, number>()
  const sections = sectionStarts.map((section, sectionIndex) => {
    const title = cleanHeadingText(section.match?.[1] || '')
    const baseId = sectionIndex === 0 ? 'overview' : slugify(title)
    const occurrence = usedIds.get(baseId) || 0
    usedIds.set(baseId, occurrence + 1)
    const id = occurrence ? `${baseId}-${occurrence + 1}` : baseId
    const nextIndex = sectionStarts[sectionIndex + 1]?.index ?? englishLines.length

    return {
      id,
      title,
      blocks: parseBlocks(englishLines.slice(section.index + 1, nextIndex)),
    }
  })

  return sections.length ? { title: sections[0]!.title, sections } : null
}
