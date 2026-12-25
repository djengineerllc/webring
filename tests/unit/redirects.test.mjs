// Runs against the built functions, so `npm run build` must come first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const members = require('../../src/data/members.json')

const locationFor = (name, referer) => {
    const { handler } = require(`../../functions/${name}.js`)
    let response
    handler({ headers: { referer } }, {}, (err, res) => {
        assert.ifError(err)
        response = res
    })
    assert.equal(response.statusCode, 303)
    return response.headers.Location
}

test('next, prev and random redirect to the right members', () => {
    const first = members[0].url
    const last = members[members.length - 1].url
    const urls = members.map(member => member.url)

    assert.equal(locationFor('next', first), members[1].url)
    assert.equal(locationFor('next', last), first)
    assert.equal(locationFor('prev', first), last)

    const random = locationFor('random', first)
    assert.ok(urls.includes(random))
    assert.notEqual(random, first)
})
