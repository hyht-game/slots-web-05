<script setup lang="ts">
definePageMeta({ layout: false })

const route = useRoute()
const { completeGoogleRedirectLogin } = useAuth()
const status = ref('Completing Google sign-in...')
const errorMessage = ref('')

function getCredentialFromCurrentRequest() {
  if (!import.meta.client) return ''

  const params = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  return params.get('credential')
    || params.get('id_token')
    || hashParams.get('credential')
    || hashParams.get('id_token')
    || ''
}

function getStateFromCurrentRequest() {
  if (!import.meta.client) return ''

  const params = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  return params.get('state') || hashParams.get('state') || ''
}

onMounted(async () => {
  const credential = getCredentialFromCurrentRequest()
  const state = getStateFromCurrentRequest()

  if (!credential) {
    errorMessage.value = 'Google did not return a valid sign-in token. Please try again.'
    status.value = 'Google sign-in failed'
    return
  }

  try {
    await completeGoogleRedirectLogin({ credential, state })
    status.value = 'Signed in successfully. Returning to the lobby...'
    await navigateTo('/', { replace: true })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Google sign-in failed. Please try again.'
    status.value = 'Google sign-in failed'
  }
})
</script>

<template>
  <main class="flex min-h-screen items-center justify-center px-6 text-center text-white">
    <section class="w-full max-w-[360px] rounded-[24px] border border-white/8 bg-[#20242D] px-6 py-7 shadow-[0_24px_70px_rgba(0,0,0,0.32)]">
      <img src="/icons/icon-google.svg" alt="" class="mx-auto h-10 w-10" />
      <h1 class="mt-4 text-[22px] font-black tracking-[-0.04em]">{{ status }}</h1>
      <p v-if="errorMessage" class="mt-3 text-[14px] leading-[1.5] text-white/58">{{ errorMessage }}</p>
      <NuxtLink
        v-if="errorMessage"
        to="/"
        replace
        class="mt-5 inline-flex h-10 items-center justify-center rounded-[12px] bg-[linear-gradient(180deg,#A41FFD_0%,#5700D9_100%)] px-5 text-[13px] font-black uppercase text-white"
      >
        Back Home
      </NuxtLink>
    </section>
  </main>
</template>
