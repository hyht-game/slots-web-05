export default defineNuxtPlugin({
  name: 'vconsole',
  enforce: 'pre',
  async setup() {
    const config = useRuntimeConfig()
    if (String(config.public.vconsoleEnabled) !== 'true') return

    try {
      const { default: VConsole } = await import('vconsole')
      const instance = new VConsole({
        theme: 'dark',
        maxLogNumber: 500,
      })

      if (import.meta.hot) {
        import.meta.hot.dispose(() => instance.destroy())
      }
    } catch {
      console.warn('[vConsole] Unable to initialize the debug panel.')
    }
  },
})
