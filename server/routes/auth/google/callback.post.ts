export default defineEventHandler(async (event) => {
  const body = await readBody<Record<string, unknown>>(event).catch(() => ({} as Record<string, unknown>))
  const credential = typeof body.credential === 'string' ? body.credential : ''
  const state = typeof body.state === 'string' ? body.state : ''

  setHeader(event, 'content-type', 'text/html; charset=utf-8')

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Completing Google sign-in</title>
  </head>
  <body style="margin:0;background:#151920;color:#fff;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;">
      <div>
        <strong style="display:block;font-size:20px;">Completing Google sign-in...</strong>
        <span style="display:block;margin-top:10px;color:rgba(255,255,255,.58);font-size:14px;">Please wait a moment.</span>
      </div>
    </div>
    <script>
      (function () {
        var credential = ${JSON.stringify(credential)};
        var state = ${JSON.stringify(state)};
        var params = new URLSearchParams();
        if (credential) params.set('credential', credential);
        if (state) params.set('state', state);
        window.location.replace('/auth/google/callback?' + params.toString());
      })();
    </script>
  </body>
</html>`
})
