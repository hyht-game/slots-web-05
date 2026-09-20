<script setup lang="ts">
import { cn } from '~/lib/utils'

const props = defineProps<{ class?: string }>()
</script>

<template>
  <div :class="cn('p-5 pb-3', props.class)">
    <slot></slot>
  </div>
</template>
