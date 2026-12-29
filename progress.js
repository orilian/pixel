// Yield between expensive renders. Never install a partial comparison.
const Work = (() => {
  const dialog = document.getElementById('workProgress')
  const bar = document.getElementById('progressValue')
  const label = document.getElementById('workLabel')
  const tick = () =>
    new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)))
  let job
  function stop() {
    if (job) job.cancelled = true
    job = null
    dialog.close()
  }
  document.getElementById('stopWork').onclick = stop
  dialog.oncancel = stop
  function start(title, total) {
    stop()
    const token = (job = {
      cancelled: false,
      close() {
        if (job === token) stop()
      },
      async finish() {
        bar.value = bar.max
        await tick()
        return !token.cancelled
      },
      async next(i) {
        if (token.cancelled) return false
        if (total) {
          bar.value = i
          label.textContent = title + ' ' + (i + 1) + ' / ' + total
        }
        await tick()
        return !token.cancelled
      },
    })
    label.textContent = title
    bar.removeAttribute('value')
    if (total) bar.max = total
    dialog.showModal()
    return token
  }
  return { start }
})()
