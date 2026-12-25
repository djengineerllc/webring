const createRing = require('./ring')
const members = require('../../src/data/members.json')

const ring = createRing(members)

// The banner passes its page as ?from=, plain links rely on the referrer.
const getSource = event =>
    (event.queryStringParameters || {}).from || event.headers.referer

// An empty ring sends visitors to its home page.
const redirect = site => {
    const url = site ? site.url : '/'
    return {
        statusCode: 303,
        headers: { Location: url },
        body: `redirecting to: ${url}`
    }
}

const createOffsetHandler = offset => (event, context, callback) =>
    callback(null, redirect(ring.getByOffset(getSource(event), offset)))

module.exports = { createOffsetHandler, getSource, redirect, ring }
