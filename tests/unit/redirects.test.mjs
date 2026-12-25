// Runs against the built functions, so `npm run build` must come first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const members = require('../../src/data/members.json')

const call = (name, event) => {
    const { handler } = require(`../../functions/${name}.js`)
    let response
    handler(event, {}, (err, res) => {
        assert.ifError(err)
        response = res
    })
    return response
}

// An empty ring sends visitors to its home page.
const destinations = members.length ? members.map(({ url }) => url) : ['/']

const routes = ['prev', 'next', 'skip-prev', 'skip-next', 'random', 'beatmatch']

for (const name of routes) {
    test(`${name} redirects into the ring`, () => {
        const response = call(name, { headers: {} })
        assert.equal(response.statusCode, 303)
        assert.ok(destinations.includes(response.headers.Location))
    })
}

test('next follows the from parameter, then the referrer', () => {
    members.forEach(({ url }, index) => {
        const expected = members[(index + 1) % members.length].url
        const viaReferrer = call('next', { headers: { referer: url } })
        const viaFrom = call('next', {
            headers: { referer: 'https://stranger.example/' },
            queryStringParameters: { from: url }
        })
        assert.equal(viaReferrer.headers.Location, expected)
        assert.equal(viaFrom.headers.Location, expected)
    })
})

test('next-5 answers with a page', () => {
    const { statusCode, body } = call('next-5', { headers: {} })
    assert.equal(statusCode, 200)
    assert.match(body, /the next 5 sites/)
})
