// A transparent high-resolution source with no outline. Used for the live demo
// and for reproducible low-resolution comparisons.
function fox() {
  const img = document.createElement('canvas')
  img.width = img.height = 1024
  const ctx = img.getContext('2d')
  ctx.scale(10.24, 10.24)
  function shape(color, path) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
  }
  function dot(x, y, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  shape('#116d73', 'M31 66L70 65L75 80L61 85L51 92L28 81Z')
  shape('#43c6ae', 'M30 66L70 66L74 75L48 86L26 76Z')
  shape(
    '#ff9734',
    'M12 12 Q26 12 39 25 Q50 22 61 25 Q74 12 88 12 Q91 29 84 45 L92 58 L76 68 Q50 89 24 68 L8 58 L16 45 Q9 29 12 12Z',
  )
  for (let flip = 0; flip < 2; flip++) {
    ctx.save()
    if (flip) {
      ctx.translate(100, 0)
      ctx.scale(-1, 1)
    }
    shape('#a23a33', 'M17 19 Q26 22 33 29 L20 40Z')
    shape('#e15b24', 'M16 45L24 37L20 49L35 63L50 72L50 78L28 71L8 58Z')
    shape('#fff1cf', 'M9 58 Q25 46 39 58 L50 63L50 78 Q33 77 23 67Z')
    dot(33, 47, 5.1, '#26162f')
    dot(34.5, 45.5, 1.55, '#fff7c6')
    ctx.restore()
  }
  shape('#341b36', 'M43 59 Q50 56 57 59 Q54 66 50 67 Q46 66 43 59')
  return img
}
