<script setup lang="ts">
const props = withDefaults(defineProps<{
  count?: number
  label?: string
  mode?: 'grid' | 'row'
}>(), {
  count: 12,
  label: 'Loading games...',
  mode: 'grid',
})

const loadingCards = computed(() => Array.from({ length: Math.max(1, props.count) }))
</script>

<template>
  <div class="game-list-loading" role="status" aria-live="polite">
    <div
      class="game-list-loading__cards"
      :class="mode === 'row' ? 'game-list-loading__cards--row' : 'game-list-loading__cards--grid'"
    >
      <div
        v-for="(_, index) in loadingCards"
        :key="index"
        class="game-list-loading__card"
        :style="{ '--loading-card-delay': `${Math.min(index, 8) * 72}ms` }"
      >
        <span class="game-list-loading__shine"></span>
        <span class="game-list-loading__poster-glow"></span>
        <span class="game-list-loading__caption"></span>
        <span class="game-list-loading__title"></span>
        <span class="game-list-loading__meta"></span>
      </div>
    </div>
    <p class="game-list-loading__label">{{ label }}</p>
  </div>
</template>

<style scoped>
.game-list-loading {
  width: 100%;
}

.game-list-loading__cards {
  display: grid;
  gap: 0.5rem;
}

.game-list-loading__cards--grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.game-list-loading__cards--row {
  display: flex;
  overflow: hidden;
}

.game-list-loading__card {
  position: relative;
  min-width: 0;
  aspect-ratio: 5 / 7;
  overflow: hidden;
  border-radius: 14px;
  background:
    radial-gradient(circle at 50% 18%, rgba(217, 184, 255, 0.16), transparent 34%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.02)),
    #171a22;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.055),
    0 12px 24px rgba(0, 0, 0, 0.18);
}

.game-list-loading__card::before {
  position: absolute;
  inset: 0;
  content: '';
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.09), transparent 22%),
    radial-gradient(circle at 18% 12%, rgba(255, 255, 255, 0.12), transparent 24%);
  opacity: 0.62;
}

.game-list-loading__cards--row .game-list-loading__card {
  width: 156px;
  flex: 0 0 156px;
}

.game-list-loading__shine {
  position: absolute;
  inset: -16%;
  z-index: 4;
  transform: translateX(-118%) rotate(8deg);
  background: linear-gradient(105deg, transparent 30%, rgba(255, 255, 255, 0.17) 48%, transparent 66%);
  animation: game-list-loading-shine 1.45s ease-in-out infinite;
  animation-delay: var(--loading-card-delay, 0ms);
}

.game-list-loading__poster-glow {
  position: absolute;
  inset: 9% 14% auto;
  height: 34%;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(179, 72, 255, 0.22), transparent 68%);
  filter: blur(12px);
  opacity: 0.8;
}

.game-list-loading__caption {
  position: absolute;
  inset: auto 0 0;
  height: 48%;
  background:
    linear-gradient(180deg, transparent 0%, rgba(88, 38, 130, 0.18) 32%, rgba(16, 18, 25, 0.88) 100%);
}

.game-list-loading__title,
.game-list-loading__meta {
  position: absolute;
  z-index: 2;
  left: 12%;
  right: 12%;
  display: block;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.08));
}

.game-list-loading__title {
  bottom: 20%;
  height: 9%;
}

.game-list-loading__meta {
  bottom: 12%;
  height: 5%;
  opacity: 0.62;
}

.game-list-loading__label {
  margin-top: 1rem;
  text-align: center;
  color: rgba(255, 255, 255, 0.42);
  font-size: 0.875rem;
  font-weight: 700;
}

@keyframes game-list-loading-shine {
  0% {
    transform: translateX(-118%) rotate(8deg);
  }

  100% {
    transform: translateX(118%) rotate(8deg);
  }
}

@media (min-width: 640px) {
  .game-list-loading__cards {
    gap: 0.75rem;
  }

  .game-list-loading__cards--grid {
    grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
  }

  .game-list-loading__card {
    border-radius: 18px;
  }
}

@media (min-width: 1024px) {
  .game-list-loading__cards--grid {
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-list-loading__shine {
    animation: none;
    transform: none;
  }
}
</style>
