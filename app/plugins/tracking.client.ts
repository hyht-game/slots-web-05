import { captureTrackingFromUrl } from '~/lib/tracking'

export default defineNuxtPlugin(() => {
  captureTrackingFromUrl()
})
