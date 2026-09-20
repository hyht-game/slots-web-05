<template>
  <div class="play-layout min-h-screen">
    <main class="min-h-screen">
      <slot />
    </main>

    <div class="hidden min-[1280px]:block">
      <TheFooter />
    </div>

    <AuthModal />
    <ClientOnly>
      <NewUserOnboardingHost />
    </ClientOnly>
    <PostAuthPromptCoordinator />
    <DailyPwaInstallPromptModal />
    <PwaInstallGuideModal />
    <InstallRewardClaimedModal />
    <MobileLandscapeBlocker />
    <UiSonner />
  </div>
</template>

<style scoped>
.play-layout {
  min-height: 100dvh;
  overflow-x: hidden;
  background: transparent;
}

@media (max-width: 1000px) {
  .play-layout,
  .play-layout > main {
    height: 100dvh;
    min-height: 0;
    overflow: hidden;
  }
}

@media (min-width: 1001px) and (max-width: 1279px) and (orientation: landscape) {
  .play-layout,
  .play-layout > main {
    height: var(--game-visual-viewport-height, 100dvh);
    min-height: 0;
    max-height: var(--game-visual-viewport-height, 100dvh);
    overflow: hidden;
  }
}
</style>
