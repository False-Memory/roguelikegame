// The page's half of cloud sign-in in the Godot web build (godot/view/cloud/cloud_link.gd evaluates this once).
// It does what only the page can: fetch /api/config, load the sign-in scripts from the issuer as
// src/account/cloud.js does, talk to Clerk, send /api/save requests with the session's token, and talk to the old
// site's save bridge (an iframe and postMessage). It decides nothing: every answer is queued as an event, and the
// game takes the queue each frame (swornCloud.take(), a JSON text). Save texts pass through untouched: the game
// writes the request body and reads the answer with its own JSON code.
(function () {
  if (window.swornCloud) return
  const queue = []
  const push = e => { queue.push(e) }
  let bridgeUrl = '', bridgeOrigin = '', bridgeReady = false, frame = null, timeoutMs = 15000, bridgeMs = 2500
  const waiting = [], calls = {}
  const script = (src, key) => new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.crossOrigin = 'anonymous'
    if (key) s.dataset.clerkPublishableKey = key
    s.src = src
    s.onload = resolve
    s.onerror = reject
    document.head.appendChild(s)
  })
  const post = m => { try { frame.contentWindow.postMessage(m, bridgeOrigin) } catch (e) { } }
  // The bridge's answers are heard for the whole visit, so a late "ready" still lets later calls through (C10).
  // Only an https bridge is opened (plain http only on this computer, for the checks), and only its own frame is
  // heard: a message from any other window of that origin is ignored.
  const openBridge = url => {
    let u = null
    try { u = new URL(url) } catch (e) { return false }
    const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost'
    if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local))) return false
    bridgeOrigin = u.origin
    bridgeUrl = url
    addEventListener('message', e => {
      if (e.origin !== bridgeOrigin || !frame || e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return
      if (e.data.type === 'sworn-bridge-ready') {
        bridgeReady = true
        for (const m of waiting.splice(0)) post(m)
        return
      }
      const c = calls[e.data.id]
      if (!c || (e.data.type !== 'sworn-save-data' && e.data.type !== 'sworn-save-deleted')) return
      delete calls[e.data.id]
      clearTimeout(c.timer)
      let host = 'previous site'
      try { host = new URL(e.data.origin || bridgeUrl).host } catch (x) { }
      push({ t: 'legacy', req: c.req, host, data: JSON.stringify(e.data.data === undefined ? null : e.data.data), ok: !!e.data.ok })
    })
  }
  window.swornCloud = {
    take() { const s = JSON.stringify(queue); queue.length = 0; return s },
    // dev: the developers' test copy, which is served at a path of the site (docs/godot/launch.md, step 4) and has its
    // own gate. The players' build signs in only at the site's root.
    start(uiPath, clerkPath, requestMs, bridgeWaitMs, dev) {
      timeoutMs = requestMs; bridgeMs = bridgeWaitMs
      if (!/^https?:$/.test(location.protocol) || !(dev || ['/', '/index.html'].includes(location.pathname))) { push({ t: 'off', why: 'address' }); return }
      fetch('/api/config', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(async c => {
        if (!c || !c.key || typeof c.issuer !== 'string' || !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(c.issuer)) { push({ t: 'off', why: 'config' }); return }
        if (typeof c.legacyBridge === 'string' && c.legacyBridge) openBridge(c.legacyBridge)
        push({ t: 'config', legacy: !!bridgeOrigin })
        try {
          await script(c.issuer + uiPath)
          await script(c.issuer + clerkPath, c.key)
          await window.Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } })
        } catch (e) { push({ t: 'fail' }); return }
        let last = null
        const tell = () => { const s = window.Clerk.session, id = s && s.id || ''; if (id === last) return; last = id; push({ t: 'session', id }) }
        push({ t: 'ready' })
        tell()
        window.Clerk.addListener(tell)
      })
    },
    // GET or PUT /api/save for the session named; the answer comes back as {t:'reply', req, status, body}
    // (status 0: no answer, -1: the session changed before the request left).
    request(req, method, body, sid) {
      const C = window.Clerk, s = C && C.session
      if (!s || s.id !== sid) { push({ t: 'reply', req, status: -1, body: '' }); return }
      Promise.resolve().then(() => s.getToken()).then(token => {
        if (!token || !C.session || C.session.id !== sid) throw Error('session')
        return fetch('/api/save', {
          method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: method === 'PUT' ? body : undefined, signal: AbortSignal.timeout(timeoutMs)
        })
      }).then(r => r.text().then(t => push({ t: 'reply', req, status: r.status, body: t })), e => push({ t: 'reply', req, status: e && e.message === 'session' ? -1 : 0, body: '' }))
    },
    // The signed-in session's token for the online server (view/online/online.gd): {t:'token', req, token}, '' for none.
    token(req) {
      const s = window.Clerk && window.Clerk.session
      Promise.resolve().then(() => s ? s.getToken() : '').then(token => push({ t: 'token', req, token: token || '' }), () => push({ t: 'token', req, token: '' }))
    },
    clerk(what) {
      const C = window.Clerk
      if (!C) return
      try {
        if (what === 'signIn') C.openSignIn()
        else if (what === 'signUp') C.openSignUp()
        else if (what === 'account') C.openUserProfile()
        else if (what === 'signOut') Promise.resolve(C.signOut()).catch(() => push({ t: 'signout_failed' }))
      } catch (e) { if (what === 'signOut') push({ t: 'signout_failed' }) }
    },
    // The old site's bridge: type 'sworn-save-read' or 'sworn-save-delete'; the answer comes back as
    // {t:'legacy', req, host, data (JSON text), ok}, or with data '' when there is no bridge or no answer in time.
    legacy(req, type) {
      if (!bridgeOrigin) { push({ t: 'legacy', req, host: '', data: '', ok: false }); return }
      const id = 'b' + Math.random().toString(36).slice(2)
      calls[id] = { req, timer: setTimeout(() => { delete calls[id]; push({ t: 'legacy', req, host: '', data: '', ok: false }) }, bridgeMs) }
      const m = { type, id }
      if (!frame) {
        frame = document.createElement('iframe')
        frame.src = bridgeUrl
        frame.hidden = true
        frame.tabIndex = -1
        frame.setAttribute('aria-hidden', 'true')
        document.body.appendChild(frame)
      }
      if (bridgeReady) post(m); else waiting.push(m)
    }
  }
})()
