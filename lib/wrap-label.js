// SVG text does not wrap, so long site names run off the edge of the map.
// Split a name into at most `maxLines` lines and mark whatever is cut.
module.exports = (text, maxChars = 18, maxLines = 2) => {
    const lines = ['']
    for (const word of text.trim().split(/\s+/)) {
        const last = lines[lines.length - 1]
        const joined = last ? `${last} ${word}` : word
        if (!last || joined.length <= maxChars) {
            lines[lines.length - 1] = joined
        } else {
            lines.push(word)
        }
    }

    const cut = line => `${line.slice(0, maxChars - 1).trimEnd()}…`
    return lines.slice(0, maxLines).map((line, index) => {
        const hidesLines = index === maxLines - 1 && lines.length > maxLines
        return hidesLines || line.length > maxChars ? cut(line) : line
    })
}
