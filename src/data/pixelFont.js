const { readFileSync } = require('fs')
const { join } = require('path')

const weights = ['400', '700']

module.exports = weights.map(weight => ({
    weight,
    base64: readFileSync(
        join(__dirname, `../assets/fonts/silkscreen-latin-${weight}-normal.woff2`),
        'base64'
    )
}))
