<script setup lang="ts">
import { cn } from '~/lib/utils'

const props = defineProps<{ class?: string }>()
</script>

<template>
  <h3 :class="cn('text-lg font-bold text-[var(--color-text-primary)]', props.class)">
    <slot></slot>
  </h3>
</template>
