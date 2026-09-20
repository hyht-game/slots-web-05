const VIEWPORT_UNIT_PATTERN = /(-?(?:\d+\.?\d*|\.\d+))(dvh|dvw|svh|svw|lvh|lvw)\b/gi
const SAFE_AREA_PATTERN = /env\(\s*(safe-area-inset-(?:top|right|bottom|left))\s*\)/gi
const LEGACY_TRANSFORM_SUPPORTS = 'not (translate: 1px)'
const LEGACY_TRANSFORM_PROCESSED = Symbol('legacy-transform-processed')

const VIEWPORT_UNIT_FALLBACKS = {
  dvh: '1vh',
  dvw: '1vw',
  svh: '1vh',
  svw: '1vw',
  lvh: '1vh',
  lvw: '1vw',
}

function addSafeAreaFallback(value) {
  SAFE_AREA_PATTERN.lastIndex = 0
  return value.replace(SAFE_AREA_PATTERN, 'env($1, 0px)')
}

function replaceViewportUnits(value) {
  VIEWPORT_UNIT_PATTERN.lastIndex = 0
  return value.replace(VIEWPORT_UNIT_PATTERN, (_, amount, unit) => {
    const normalizedUnit = unit.toLowerCase()
    return `calc(var(--app-${normalizedUnit}, ${VIEWPORT_UNIT_FALLBACKS[normalizedUnit]}) * ${amount})`
  })
}

function splitTopLevelWhitespace(value) {
  const parts = []
  let current = ''
  let depth = 0

  for (const character of value.trim()) {
    if (character === '(') depth += 1
    if (character === ')') depth = Math.max(0, depth - 1)

    if (/\s/.test(character) && depth === 0) {
      if (current) parts.push(current)
      current = ''
      continue
    }

    current += character
  }

  if (current) parts.push(current)
  return parts
}

function getCustomProperties(rule) {
  const properties = new Map()

  for (const node of rule.nodes || []) {
    if (node.type === 'decl' && node.prop.startsWith('--')) {
      properties.set(node.prop, node.value.trim())
    }
  }

  return properties
}

function resolveCustomProperty(value, customProperties) {
  const match = value.match(/^var\(\s*(--[^,\s)]+)(?:\s*,[^)]*)?\)$/)
  return match?.[1] && customProperties.has(match[1])
    ? customProperties.get(match[1])
    : value
}

function normalizeScaleValue(value, customProperties) {
  const resolved = resolveCustomProperty(value, customProperties)
  const percentage = resolved.match(/^(-?(?:\d+\.?\d*|\.\d+))%$/)
  return percentage ? String(Number(percentage[1]) / 100) : resolved
}

function toTranslateFunction(value) {
  if (!value || value === 'none') return ''
  const parts = splitTopLevelWhitespace(value)
  if (parts.length === 1) return `translate(${parts[0]})`
  if (parts.length === 2) return `translate(${parts[0]}, ${parts[1]})`
  if (parts.length === 3) return `translate3d(${parts.join(', ')})`
  return ''
}

function toRotateFunction(value) {
  if (!value || value === 'none') return ''
  const parts = splitTopLevelWhitespace(value)
  if (parts.length === 1) return `rotate(${parts[0]})`
  if (parts.length === 4) return `rotate3d(${parts.join(', ')})`
  return ''
}

function toScaleFunction(value, customProperties) {
  if (!value || value === 'none') return ''
  const parts = splitTopLevelWhitespace(value).map(part => normalizeScaleValue(part, customProperties))
  if (parts.length === 1) return `scale(${parts[0]})`
  if (parts.length === 2) return `scale(${parts.join(', ')})`
  if (parts.length === 3) return `scale3d(${parts.join(', ')})`
  return ''
}

function isInsideKeyframes(rule) {
  let parent = rule.parent

  while (parent) {
    if (parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return true
    parent = parent.parent
  }

  return false
}

function createLegacyTransformFallback(rule) {
  if (isInsideKeyframes(rule)) return null

  const declarations = new Map()
  for (const node of rule.nodes || []) {
    if (node.type === 'decl' && ['translate', 'rotate', 'scale', 'transform'].includes(node.prop)) {
      declarations.set(node.prop, node.value.trim())
    }
  }

  if (![...declarations.keys()].some(property => property !== 'transform')) return null

  const customProperties = getCustomProperties(rule)
  const functions = [
    toTranslateFunction(declarations.get('translate')),
    toRotateFunction(declarations.get('rotate')),
    toScaleFunction(declarations.get('scale'), customProperties),
  ].filter(Boolean)
  const existingTransform = declarations.get('transform')
  if (existingTransform && existingTransform !== 'none') functions.push(existingTransform)

  return functions.join(' ')
}

export default function postcssLegacyCssFallback() {
  return {
    postcssPlugin: 'postcss-legacy-css-fallback',
    Declaration(declaration) {
      const normalizedValue = addSafeAreaFallback(declaration.value)
      if (normalizedValue !== declaration.value) declaration.value = normalizedValue

      VIEWPORT_UNIT_PATTERN.lastIndex = 0
      if (!VIEWPORT_UNIT_PATTERN.test(declaration.value)) return

      const fallbackValue = replaceViewportUnits(declaration.value)
      if (fallbackValue === declaration.value) return

      const previous = declaration.prev()
      if (previous?.type === 'decl'
        && previous.prop === declaration.prop
        && previous.value === fallbackValue) {
        return
      }

      declaration.cloneBefore({ value: fallbackValue })
    },
    Rule(rule) {
      if (rule[LEGACY_TRANSFORM_PROCESSED]) return
      rule[LEGACY_TRANSFORM_PROCESSED] = true

      const fallbackValue = createLegacyTransformFallback(rule)
      if (!fallbackValue || !rule.parent) return

      const sourceDeclaration = (rule.nodes || []).find(node => node.type === 'decl')
      if (!sourceDeclaration) return

      const fallbackRule = rule.clone({ nodes: [] })
      fallbackRule[LEGACY_TRANSFORM_PROCESSED] = true
      fallbackRule.append(sourceDeclaration.clone({ prop: 'transform', value: fallbackValue }))
      rule.parent.insertAfter(rule, {
        name: 'supports',
        params: LEGACY_TRANSFORM_SUPPORTS,
        nodes: [fallbackRule],
      })
    },
  }
}
