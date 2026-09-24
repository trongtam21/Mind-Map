/* global window, document, fetch, setInterval, clearInterval, setTimeout */
// Read-only mind map viewer.
//
// - loads exactly one shared mind map (identified by the share token in the page)
// - renders it fullscreen with simple-mind-map in readonly mode
// - supports pan (drag / wheel) and zoom (buttons, ctrl+wheel, pinch)
// - has no editing capability at all: no create/update/delete of nodes, edges
//   or any other data. There is not a single write endpoint on this server.
// - keeps checking the share status so an expired or revoked link disappears
//   immediately, even if the page is already open.
;(function () {
  var token = (document.querySelector('meta[name="share-token"]') || {}).content || ''
  var mapEl = document.getElementById('map')
  var els = {
    name: document.getElementById('name'),
    expiry: document.getElementById('expiry'),
    scale: document.getElementById('scale'),
    loading: document.getElementById('loading'),
    message: document.getElementById('message'),
    messageTitle: document.getElementById('messageTitle'),
    messageText: document.getElementById('messageText'),
    zoomIn: document.getElementById('zoomIn'),
    zoomOut: document.getElementById('zoomOut'),
    fit: document.getElementById('fitBtn'),
    fs: document.getElementById('fsBtn')
  }

  var mindMap = null
  var expiresAt = 0
  var statusTimer = null
  var clockTimer = null
  var userInteracted = false
  var dead = false

  // ---------------------------------------------------------------- helpers
  function api(path) {
    // Two things matter here when the viewer is reached through ngrok:
    // 1. the "Ngrok-Skip-Browser-Warning" header (and the same-origin cookie
    //    set by the interstitial click) so ngrok answers with the real
    //    response instead of its HTML warning page;
    // 2. same-origin credentials, because with "omit" the cookie would be
    //    dropped and every data request would come back as that HTML page.
    return fetch(path, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Ngrok-Skip-Browser-Warning': '1' }
    })
  }

  function showMessage(title, text) {
    els.messageTitle.textContent = title
    els.messageText.textContent = text
    els.message.classList.remove('hidden')
  }

  function hideLoading() {
    els.loading.classList.add('hidden')
  }

  function destroy() {
    dead = true
    if (statusTimer) clearInterval(statusTimer)
    if (clockTimer) clearInterval(clockTimer)
    if (mindMap) {
      try {
        mindMap.destroy()
      } catch (e) {
        /* ignore */
      }
      mindMap = null
    }
  }

  function linkDead() {
    if (dead) return
    destroy()
    hideLoading()
    showMessage(
      'This share link is no longer available',
      'The link has expired or has been stopped by the owner.'
    )
  }

  function formatRemaining(ms) {
    var total = Math.max(0, Math.round(ms / 1000))
    var h = Math.floor(total / 3600)
    var m = Math.floor((total % 3600) / 60)
    var s = total % 60
    if (h > 0) return h + 'h ' + m + 'm'
    if (m > 0) return m + 'm ' + (s < 10 ? '0' + s : s) + 's'
    return s + 's'
  }

  function tickClock() {
    if (!expiresAt) return
    var left = expiresAt - Date.now()
    if (left <= 0) {
      linkDead()
      return
    }
    els.expiry.textContent = 'Expires in ' + formatRemaining(left)
    els.expiry.classList.toggle('warn', left < 5 * 60 * 1000)
  }

  async function checkStatus() {
    if (dead) return
    try {
      var res = await api('/api/shared/' + encodeURIComponent(token) + '/status')
      if (res.status === 410 || res.status === 404 || res.status === 429) {
        linkDead()
        return
      }
      if (res.ok) {
        var body = await res.json()
        if (body.expiresAt) {
          expiresAt = body.expiresAt
          tickClock()
        }
      }
    } catch (e) {
      // network hiccups must not blank an already loaded map
    }
  }

  function updateScale() {
    if (!mindMap) return
    els.scale.textContent = Math.round((mindMap.view.scale || 1) * 100) + '%'
  }

  // The renderer is published as a UMD bundle: depending on the build it is
  // either the constructor itself or an object with a `default` export.
  function resolveRenderer() {
    var lib = window.simpleMindMap
    if (typeof lib === 'function') return { MindMap: lib, iconList: lib.iconList || [] }
    if (lib && typeof lib.default === 'function') {
      return { MindMap: lib.default, iconList: lib.default.iconList || [] }
    }
    return null
  }

  function fit() {
    if (!mindMap || dead) return
    try {
      mindMap.view.fit()
    } catch (e) {
      /* ignore */
    }
    updateScale()
  }

  // ------------------------------------------------------------- rendering
  function initMindMap(payload) {
    var renderer = resolveRenderer()
    if (!renderer) throw new Error('the mind map renderer failed to load')
    var data = payload.data || {}
    // .smm files store { root, layout, theme, view, frames }, some files only
    // store the raw node tree.
    var root = data.root || data

    var options = {
      el: mapEl,
      data: root,
      // hard read-only: no node/edge creation, editing or deletion
      readonly: true,
      beforeTextEdit: function () {
        return false
      },
      enableAutoEnterTextEditWhenKeydown: false,
      layout: data.layout,
      frameData: data.frames || [],
      iconList: renderer.iconList,
      // the owner's saved zoom/pan is ignored: the whole map must be visible
      fit: false,
      initRootNodePosition: ['center', 'center'],
      // keep links under control (only real http(s) links open)
      customHyperlinkJump: function (link) {
        if (/^https?:\/\//i.test(link)) {
          window.open(link, '_blank', 'noopener,noreferrer')
        }
      },
      errorHandler: function (code, err) {
        console.error(code, err)
      }
    }
    if (data.theme && data.theme.template) {
      options.theme = data.theme.template
      options.themeConfig = data.theme.config || {}
    }

    mindMap = new renderer.MindMap(options)

    var fitted = false
    var refit = function () {
      if (fitted || userInteracted || dead) return
      fitted = true
      fit()
      // images inside nodes change the size of the map, fit again once they
      // had a chance to load (as long as the user has not touched the view)
      setTimeout(function () {
        if (!userInteracted) fit()
      }, 900)
    }
    mindMap.on('node_tree_render_end', refit)
    mindMap.on('scale', updateScale)
    ;['wheel', 'mousedown', 'touchstart', 'keydown'].forEach(function (type) {
      mapEl.addEventListener(
        type,
        function () {
          userInteracted = true
        },
        { passive: true }
      )
    })

    window.addEventListener('resize', function () {
      if (!mindMap || dead) return
      mindMap.resize()
      if (!userInteracted) fit()
    })

    hideLoading()
    refit()
    updateScale()
  }

  // ---------------------------------------------------------------- events
  els.zoomIn.addEventListener('click', function () {
    if (!mindMap) return
    userInteracted = true
    mindMap.view.enlarge()
    updateScale()
  })

  els.zoomOut.addEventListener('click', function () {
    if (!mindMap) return
    userInteracted = true
    mindMap.view.narrow()
    updateScale()
  })

  els.fit.addEventListener('click', function () {
    if (!mindMap) return
    fit()
  })

  els.fs.addEventListener('click', function () {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen()
      } else {
        document.documentElement.requestFullscreen()
      }
    } catch (e) {
      /* fullscreen not allowed */
    }
  })

  document.addEventListener('fullscreenchange', function () {
    els.fs.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'
    if (mindMap) setTimeout(function () { mindMap.resize() }, 120)
  })

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) checkStatus()
  })

  // ------------------------------------------------------------------- run
  async function main() {
    if (!token) {
      showMessage('Invalid link', 'This url does not contain a share id.')
      return
    }
    var res
    try {
      res = await api('/api/shared/' + encodeURIComponent(token))
    } catch (e) {
      hideLoading()
      showMessage('Cannot reach the server', 'Please try again in a moment.')
      return
    }
    if (res.status === 410 || res.status === 404) {
      hideLoading()
      showMessage(
        'This share link is no longer available',
        'The link has expired or has been stopped by the owner.'
      )
      dead = true
      return
    }
    if (res.status === 429) {
      hideLoading()
      showMessage('Too many requests', 'Please try again later.')
      return
    }
    if (!res.ok) {
      hideLoading()
      showMessage('Unable to load this mind map', 'The server responded with an error.')
      return
    }

    // A gateway (such as the ngrok interstitial) may answer 200 with an HTML
    // page: json() would throw and, uncaught, leave the spinner running forever.
    var payload
    try {
      payload = await res.json()
    } catch (e) {
      hideLoading()
      showMessage(
        'Cannot reach the server',
        'The server or a network gateway sent an unexpected response. Please try again in a moment.'
      )
      return
    }
    if (!payload || !payload.data) {
      hideLoading()
      showMessage('Unable to load this mind map', 'The shared file is empty.')
      return
    }

    expiresAt = payload.expiresAt || 0
    els.name.textContent = payload.name || 'Mind Map'
    document.title = (payload.name || 'Mind Map') + ' (read-only)'
    tickClock()

    try {
      initMindMap(payload)
    } catch (e) {
      console.error(e)
      hideLoading()
      showMessage('Unable to render this mind map', String(e && e.message ? e.message : e))
      return
    }

    clockTimer = setInterval(tickClock, 1000)
    statusTimer = setInterval(checkStatus, 10000)
  }

  main()
})()
