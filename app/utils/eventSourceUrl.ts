/** Keep the page address without query parameters or a fragment. */
export function stripEventSourceUrlParams(url: string): string {
  return url.trim().split(/[?#]/, 1)[0] || ''
}
