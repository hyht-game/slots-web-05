(function () {
  if (typeof window === 'undefined' || window.__hyhtPwaCaptureBound) return;

  window.__hyhtPwaCaptureBound = true;
  window.__hyhtInitialPageUrl = window.__hyhtInitialPageUrl || window.location.href;
  window.__hyhtDeferredInstallPrompt = window.__hyhtDeferredInstallPrompt || null;
  window.__hyhtPwaPromptReady = !!window.__hyhtDeferredInstallPrompt;
  window.__hyhtPwaInstalled = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    window.__hyhtDeferredInstallPrompt = event;
    window.__hyhtPwaPromptReady = true;
  });

  window.addEventListener('appinstalled', function () {
    window.__hyhtDeferredInstallPrompt = null;
    window.__hyhtPwaPromptReady = false;
    window.__hyhtPwaInstalled = true;
  });
})();
