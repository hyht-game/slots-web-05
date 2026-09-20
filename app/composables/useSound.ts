import { ref } from 'vue'

const soundsInitialized = ref(false)
const muted = ref(false)
const masterVolume = ref(0.5)

export function useSound() {
  function initSounds() {
    soundsInitialized.value = true
  }

  function playClick() {
    // 模拟 - 无实际音频文件
  }

  function playWin() {
    // 模拟
  }

  function playSpin() {
    // 模拟
  }

  function toggleMute() {
    muted.value = !muted.value
  }

  function setVolume(vol: number) {
    masterVolume.value = Math.max(0, Math.min(1, vol))
  }

  return {
    soundsInitialized,
    muted,
    masterVolume,
    initSounds,
    playClick,
    playWin,
    playSpin,
    toggleMute,
    setVolume,
  }
}
