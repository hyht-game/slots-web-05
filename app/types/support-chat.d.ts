declare module '#app' {
  interface NuxtApp {
    $hideSupportChat: () => void
    $openSupportChat: () => Promise<void>
    $refreshSupportProfile: () => Promise<void>
  }
}

declare module 'vue' {
  interface ComponentCustomProperties {
    $hideSupportChat: () => void
    $openSupportChat: () => Promise<void>
    $refreshSupportProfile: () => Promise<void>
  }
}

export {}
