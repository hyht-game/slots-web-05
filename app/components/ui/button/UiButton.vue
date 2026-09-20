<script setup lang="ts">
import { type VariantProps, cva } from 'class-variance-authority'
import { cn } from '~/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-all duration-200 focus:outline-none focus-visible:outline-none focus-visible:ring-0 disabled:pointer-events-none rounded-xl cursor-pointer',
  {
    variants: {
      variant: {
        hthy:
          'bg-gradient-to-r from-[#A639F5] to-[#7B2FBE] text-white hover:from-[#C065FF] hover:to-[#A639F5] disabled:from-[rgba(166,57,245,0.32)] disabled:to-[rgba(123,47,190,0.32)] shadow-lg hover:shadow-[#A639F5]/20',
        gold:
          'bg-gradient-to-r from-[#f0a500] to-[#c78400] disabled:from-[rgba(240,165,0,0.32)] disabled:to-[rgba(199,132,0,0.32)] text-[#0d0a1a] hover:shadow-[#f0a500]/20',
        secondary:
          'bg-[#141419] disabled:bg-[rgba(20,20,25,0.36)] text-white border border-[rgba(255,255,255,0.06)] hover:bg-[#1c1c22] hover:border-[rgba(255,255,255,0.12)]',
        ghost:
          'text-white/50 hover:text-white hover:bg-white/5',
        destructive:
          'bg-red-600/80 disabled:bg-red-600/30 text-white hover:bg-red-600',
      },
      size: {
        default: 'h-10 px-4 py-2 text-sm',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-12 px-6 text-base',
        xl: 'h-14 px-8 text-lg',
        icon: 'h-10 w-10',
        'icon-sm': 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'hthy',
      size: 'default',
    },
  },
)

interface Props {
  variant?: VariantProps<typeof buttonVariants>['variant']
  size?: VariantProps<typeof buttonVariants>['size']
  as?: string
  disabled?: boolean
  class?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'hthy',
  size: 'default',
  as: 'button',
  disabled: false,
})

const tag = computed(() => props.as as any)
</script>

<template>
  <component
    :is="tag"
    :data-variant="variant"
    :class="cn('ui-button', buttonVariants({ variant, size }), props.class)"
    :disabled="disabled"
  >
    <slot />
  </component>
</template>

<style scoped>
.ui-button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  transform: translateZ(0);
  transition:
    transform 0.22s cubic-bezier(0.18, 0.9, 0.24, 1),
    filter 0.22s ease,
    box-shadow 0.22s cubic-bezier(0.18, 0.9, 0.24, 1);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.42),
    inset 0 9px 16px rgba(255, 255, 255, 0.13),
    inset 0 -4px 0 rgba(0, 0, 0, 0.22),
    inset 0 -10px 18px rgba(0, 0, 0, 0.12),
    0 12px 0 rgba(0, 0, 0, 0.08),
    0 18px 34px rgba(0, 0, 0, 0.24);
}

.ui-button::before {
  content: '';
  position: absolute;
  inset: 1px 1px auto;
  z-index: 1;
  height: 48%;
  border-radius: inherit;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 255, 255, 0.46), transparent 62%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0));
  opacity: 0.62;
  transition:
    opacity 0.22s ease,
    transform 0.22s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.ui-button::after {
  content: '';
  position: absolute;
  top: -75%;
  bottom: -75%;
  left: -78%;
  z-index: 1;
  width: 38%;
  pointer-events: none;
  background: linear-gradient(112deg, transparent 0%, rgba(255, 255, 255, 0.02) 21%, rgba(255, 255, 255, 0.42) 48%, rgba(255, 255, 255, 0.15) 59%, transparent 82%);
  filter: blur(0.6px);
  opacity: 0;
  transform: skewX(-20deg) translateX(0);
  transition:
    opacity 0.18s ease,
    transform 0.82s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.ui-button:hover:not(:disabled) {
  filter: brightness(1.055) saturate(1.04);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.5),
    inset 0 10px 18px rgba(255, 255, 255, 0.16),
    inset 0 -4px 0 rgba(0, 0, 0, 0.2),
    inset 0 -10px 18px rgba(0, 0, 0, 0.1),
    0 13px 0 rgba(0, 0, 0, 0.075),
    0 22px 40px rgba(0, 0, 0, 0.28);
}

.ui-button:hover:not(:disabled)::after {
  opacity: 0.82;
  transform: skewX(-20deg) translateX(430%);
}

.ui-button:hover:not(:disabled)::before {
  opacity: 0.82;
  transform: translateY(-1px);
}

.ui-button:active:not(:disabled) {
  transform: translateY(2px) scale(0.982);
  filter: brightness(0.96) saturate(1.01);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 3px 8px rgba(0, 0, 0, 0.18),
    inset 0 -1px 0 rgba(0, 0, 0, 0.16),
    0 5px 12px rgba(0, 0, 0, 0.18);
}

@media (prefers-reduced-motion: reduce) {
  .ui-button,
  .ui-button::before,
  .ui-button::after {
    transition-duration: 1ms;
  }
}
</style>

<style scoped>
.ui-button[data-variant='secondary'],
.ui-button[data-variant='ghost'] {
  box-shadow: none;
  filter: none;
  transform: none;
  color: #d9cee9;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease;
}
.ui-button[data-variant='secondary'] {
  background: var(--app-control-surface);
  border: 1px solid var(--app-control-border);
}
.ui-button[data-variant='ghost'] { background: transparent; }
.ui-button[data-variant='secondary']::before,
.ui-button[data-variant='secondary']::after,
.ui-button[data-variant='ghost']::before,
.ui-button[data-variant='ghost']::after { display: none; }
@media (hover: hover) {
  .ui-button[data-variant='secondary']:hover:not(:disabled),
  .ui-button[data-variant='ghost']:hover:not(:disabled) { background: var(--app-control-hover); color: #fff; box-shadow: none; filter: none; transform: none; }
}
.ui-button[data-variant='secondary']:active:not(:disabled),
.ui-button[data-variant='ghost']:active:not(:disabled) { background: var(--app-control-hover); box-shadow: none; filter: none; transform: none; }
.ui-button:disabled { opacity: 0.5; }
</style>
