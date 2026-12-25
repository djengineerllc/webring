// Runs against the built functions, so `npm run build` must come first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const members = require('../../src/data/members.json')
const urls = members.map(member => member.url)

const call = (name, { referer, from } = {}) => {
    const { handler } = require(`../../functions/${name}.js`)
    let response
    const event = {
        headers: { referer },
        queryStringParameters: from ? { from } : {}
    }
    handler(event, {}, (err, res) => {
        assert.ifError(err)
        response = res
    })
    return response
}

const locationFor = (name, source) => {
    const response = call(name, source)
    assert.equal(response.statusCode, 303)
    return response.headers.Location
}

test('next, prev and random redirect to the right members', () => {
    const referer = urls[0]

    assert.equal(locationFor('next', { referer }), urls[1])
    assert.equal(locationFor('next', { referer: urls.at(-1) }), urls[0])
    assert.equal(locationFor('prev', { referer }), urls.at(-1))

    const random = locationFor('random', { referer })
    assert.ok(urls.includes(random))
    assert.notEqual(random, urls[0])
})

test('skip links jump over one member and wrap around', () => {
    assert.equal(locationFor('skip-next', { referer: urls[0] }), urls[2])
    assert.equal(locationFor('skip-next', { referer: urls.at(-1) }), urls[1])
    assert.equal(locationFor('skip-prev', { referer: urls[0] }), urls.at(-2))
})

test('every member is recognised when the browser only sends its origin', () => {
    urls.forEach((url, index) => {
        const referer = `${new URL(url).origin}/`
        assert.equal(
            locationFor('next', { referer }),
            urls[(index + 1) % urls.length]
        )
    })
})

test('the from parameter wins over the referrer', () => {
    const source = { referer: urls[4], from: `${urls[0]}some/page` }
    assert.equal(locationFor('next', source), urls[1])
})

test('unknown and malformed sources still land on a member', () => {
    for (const referer of [undefined, 'nonsense', 'https://example.com/']) {
        assert.ok(urls.includes(locationFor('next', { referer })))
    }
})

test('next-5 lists the five following members', () => {
    const { statusCode, body } = call('next-5', { referer: urls[0] })
    assert.equal(statusCode, 200)
    const listed = [...body.matchAll(/<li><a href="([^"]+)"/g)].map(m => m[1])
    assert.deepEqual(listed, urls.slice(1, 6))
})
