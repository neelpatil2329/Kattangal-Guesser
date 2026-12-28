const town = [[11.3187,75.9395],[11.319,75.941],[11.317,75.939],
  [11.316,75.941],[11.321,75.94],[11.32,75.942],[11.318,75.943]]
const campus = [[11.322,75.934],[11.321,75.932],[11.319,75.933],
  [11.323,75.933],[11.322,75.936],[11.320,75.936],[11.321,75.930]]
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

if (typeof module !== 'undefined') module.exports = {distanceMetres, points, chooseFive, town, campus}
