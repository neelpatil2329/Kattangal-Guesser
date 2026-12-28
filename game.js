// Points are [latitude, longitude] in degrees.
function distanceMetres([lat1, lon1], [lat2, lon2]) {
  const rad = Math.PI / 180
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
    Math.sin((lon2 - lon1) * rad / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)))
}

// Every additional 250 metres halves the score.
function points(metres) {
  return Math.round(5000 * 2 ** (-metres / 250))
}

function chooseFive(pool) {
  const shuffled = [...pool]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled.slice(0, 5)
}

if (typeof module !== 'undefined') module.exports = {distanceMetres, points, chooseFive}
