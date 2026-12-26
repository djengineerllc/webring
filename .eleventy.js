const syntaxHighlight = require('@11ty/eleventy-plugin-syntaxhighlight')
const htmlMinifier = require('html-minifier')
const wrapLabel = require('./lib/wrap-label')

// Netlify runs these functions in production. `eleventy --serve` does not, so
// answer the same routes from the dev server.
const ringRoutes = [
    'prev',
    'next',
    'skip-prev',
    'skip-next',
    'random',
    'next-5',
    'beatmatch'
]

const serveRingRoutes = (req, res, next) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    const name = pathname.slice(1)
    if (!ringRoutes.includes(name)) return next()

    const event = {
        headers: req.headers,
        queryStringParameters: Object.fromEntries(searchParams)
    }
    require(`./_lambda/${name}`).handler(event, {}, (err, response) => {
        if (err) return next(err)
        res.writeHead(response.statusCode, response.headers)
        res.end(response.body)
    })
}

module.exports = function (config) {
    config.addPlugin(syntaxHighlight)

    config.addLayoutAlias('base', 'base.njk')
    config.addLayoutAlias('page', 'page.njk')

    config.addFilter('mapNodes', function (nodes, radius, width, height) {
        return nodes.map((node, index) => {
            const angle = (index / (nodes.length / 2)) * Math.PI
            const x = radius * Math.cos(angle) + width / 2
            const y = radius * Math.sin(angle) + height / 2

            return {
                title: node.title,
                label: wrapLabel(node.title),
                url: node.url,
                x,
                y
            }
        })
    })

    config.addTransform('htmlmin', function (content, outputPath) {
        if (outputPath.endsWith('.html')) {
            return htmlMinifier.minify(content, {
                useShortDoctype: true,
                removeComments: true,
                collapseWhitespace: true
            })
        }
        return content
    })

    config.setBrowserSyncConfig({ middleware: [serveRingRoutes] })

    config.addPassthroughCopy('src/assets/images')
    config.addPassthroughCopy('src/assets/fonts')
    config.addPassthroughCopy('src/assets/scripts/sign-in-return.js')

    return {
        dir: {
            input: 'src',
            output: 'dist',
            includes: 'includes',
            layouts: 'layouts',
            data: 'data'
        },
        templateFormats: ['njk', 'md', '11ty.js'],
        htmlTemplateEngine: 'njk',
        markdownTemplateEngine: 'njk',
        passthroughFileCopy: true
    }
}
