// Minimal static server for the built site in dist/.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../dist/', import.meta.url))
const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.xml': 'application/xml',
    '.svg': 'image/svg+xml'
}

createServer(async (req, res) => {
    let { pathname } = new URL(req.url, 'http://localhost')
    if (pathname.endsWith('/')) pathname += 'index.html'
    try {
        const body = await readFile(join(root, pathname))
        const type = types[extname(pathname)] || 'application/octet-stream'
        res.writeHead(200, { 'Content-Type': type }).end(body)
    } catch {
        res.writeHead(404).end()
    }
}).listen(4173, '127.0.0.1')
