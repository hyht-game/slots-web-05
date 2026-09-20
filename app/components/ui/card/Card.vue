<script setup lang="ts">
import { cn } from '~/lib/utils'

const props = defineProps<{
  class?: string
}>()
</script>

<template>
  <div :class="cn('rounded-xl bg-[var(--color-surface-card)] border border-[var(--color-border)]', $props.class)">
    <slot></slot>
  </div>
</template>
