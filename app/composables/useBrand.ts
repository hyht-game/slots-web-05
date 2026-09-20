import { resolveBrandByHostname } from '~/config/brands'

export function useBrand() {
  return resolveBrandByHostname(useRequestURL().hostname)
}
