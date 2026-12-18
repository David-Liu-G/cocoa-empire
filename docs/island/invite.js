(() => {
  const share = document.getElementById('send-link')
  const status = document.getElementById('sent')
  const field = document.getElementById('manual')
  // Share only the published page, never this user's current URL or query string.
  const url = document.querySelector('link[rel="canonical"]').href
  const zh = document.documentElement.lang.startsWith('zh')
  const title = zh ? '可可帝国' : 'Cocoa Empire'
  share.textContent = navigator.share ? share.textContent : (zh ? '复制游戏链接' : 'Copy game link')
  share.hidden = false
  share.addEventListener('click', async () => {
    field.hidden = true
    status.textContent = ''
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({title, url})
        return
      } catch (error) {
        if (error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      status.textContent = zh ? '已复制' : 'Copied'
    } catch {
      field.value = url
      field.hidden = false
      field.focus()
      field.select()
      status.textContent = zh ? '请复制下方链接' : 'Copy the link below'
    }
  })
})()

document.getElementById('watch').addEventListener('click', event => {
  event.preventDefault()
  const film = document.getElementById('movie')
  film.scrollIntoView({block:'center'})
  film.focus({preventScroll:true})
  film.play().catch(() => { /* Native playback controls remain available. */ })
})
