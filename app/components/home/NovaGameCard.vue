<script setup lang="ts">
import type { Game } from '~/mock/games'

defineProps<{
  eager?: boolean
  game: Game
  image: string
  title?: string
}>()

const emit = defineEmits<{
  activate: [game: Game]
}>()
</script>

<template>
  <button
    type="button"
    class="nova-game-card"
    :aria-label="`Play ${title || game.name}`"
    @click="emit('activate', game)"
  >
    <img
      :src="image"
      :alt="title || game.name"
      class="nova-game-card__image"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : 'auto'"
      draggable="false"
    >
    <span class="nova-game-card__scrim" aria-hidden="true"></span>
    <span class="nova-game-card__title">{{ title || game.name }}</span>
  </button>
</template>

<style scoped>
.nova-game-card {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 5 / 7;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 9px;
  background: #060916;
  padding: 0;
  color: #fff;
  box-shadow: 0 7px 12px rgba(0, 0, 0, 0.42), 0 2px 10px rgba(34, 211, 238, 0.16);
  cursor: pointer;
  isolation: isolate;
}

.nova-game-card__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 220ms ease;
}

.nova-game-card__scrim {
  position: absolute;
  inset: auto 0 0;
  height: 38px;
  background: linear-gradient(180deg, rgba(8, 23, 51, 0), rgba(169, 92, 255, 0.28) 55%, rgba(18, 14, 46, 0.92));
  backdrop-filter: blur(1.5px);
}

.nova-game-card__title {
  position: absolute;
  right: 5px;
  bottom: 8px;
  left: 5px;
  display: -webkit-box;
  overflow: hidden;
  font-family: var(--font-display-condensed);
  font-size: 9px;
  font-weight: 400;
  line-height: 10px;
  text-align: center;
  text-shadow: 0 1px 2px rgba(5, 10, 31, 0.75);
  text-transform: uppercase;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.nova-game-card:focus-visible {
  outline: 2px solid #2ee5ff;
  outline-offset: 2px;
}

@media (hover: hover) {
  .nova-game-card:hover .nova-game-card__image {
    transform: scale(1.045);
  }
}

@media (min-width: 1001px) {
  .nova-game-card {
    border-radius: 12px;
  }

  .nova-game-card__title {
    right: 10px;
    bottom: 12px;
    left: 10px;
    font-size: 12px;
    line-height: 14px;
  }

  .nova-game-card__scrim {
    height: 58px;
  }
}
</style>
