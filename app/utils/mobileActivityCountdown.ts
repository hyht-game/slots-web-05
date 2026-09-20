export function formatMobileActivityCountdown(label: string) {
  const parts = label.match(/\d+\s*[DHMS]/gi)
  if (!parts?.length) return label
  const first = parts.findIndex(part => Number.parseInt(part, 10) > 0)
  return parts.slice(first < 0 ? -1 : first, first < 0 ? undefined : first + 2)
    .map(part => part.replace(/\s/g, '').toUpperCase()).join(':')
}
