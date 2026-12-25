const { getSource, ring } = require('./common/utils')
const meta = require('../src/data/meta.json')

const escapeHtml = text =>
    String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

exports.handler = (event, context, callback) => {
    const title = `${escapeHtml(meta.title)}: the next 5 sites`
    const items = ring.getUpcoming(getSource(event), 5)
        .map(
            ({ title, url }) =>
                `<li><a href="${escapeHtml(url)}">${escapeHtml(title)}</a></li>`
        )
        .join('')

    callback(null, {
        statusCode: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
        body: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<link rel="stylesheet" href="/assets/styles/main.css">
</head>
<body>
<main class="page"><section class="panel"><div class="panel__body">
<h1>${title}</h1>
${items ? `<ol>${items}</ol>` : '<p>No other sites yet.</p>'}
<p>[<a href="/#members">List Sites</a>]</p>
</div></section></main>
</body>
</html>`
    })
}
