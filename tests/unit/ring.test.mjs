import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const createRing = require('../../_lambda/common/ring')
const members = require('../fixtures/members.json')

const ring = createRing(members)
const [first] = members

test('steps move around the ring and wrap at both ends', () => {
    assert.equal(ring.getByOffset(first.url, 1), members[1])
    assert.equal(ring.getByOffset(first.url, 2), members[2])
    assert.equal(ring.getByOffset(first.url, -1), members.at(-1))
    assert.equal(ring.getByOffset(first.url, -2), members.at(-2))
    assert.equal(ring.getByOffset(members.at(-1).url, 2), members[1])
})

test('every member is recognised when the browser only sends its origin', () => {
    members.forEach((member, index) => {
        const origin = `${new URL(member.url).origin}/`
        assert.equal(
            ring.getByOffset(origin, 1),
            members[(index + 1) % members.length]
        )
    })
})

test('members sharing a host are told apart by path', () => {
    const shared = [
        { url: 'https://host.example/' },
        { url: 'https://host.example/~dj/' },
        { url: 'https://other.example/' }
    ]
    const from = 'https://host.example/~dj/mixes.html'
    assert.equal(createRing(shared).getByOffset(from, 1), shared[2])
})

test('random never returns the current member', () => {
    for (let i = 0; i < 50; i++) {
        assert.notEqual(ring.getRandom(first.url), first)
    }
})

test('unknown and malformed sources still land on a member', () => {
    for (const from of [undefined, 'nonsense', 'https://stranger.example/']) {
        assert.ok(members.includes(ring.getByOffset(from, 1)))
    }
})

test('upcoming lists the members that follow', () => {
    assert.deepEqual(ring.getUpcoming(first.url, 5), members.slice(1, 6))
    assert.equal(ring.getUpcoming(first.url, 99).length, members.length - 1)
})

test('rings with one or no members do not break', () => {
    const solo = createRing([first])
    assert.equal(solo.getByOffset(first.url, 1), first)
    assert.equal(solo.getRandom(first.url), first)
    assert.equal(solo.getBeatmatch(first.url), first)

    const empty = createRing([])
    assert.equal(empty.getByOffset(first.url, 1), undefined)
    assert.equal(empty.getRandom(), undefined)
    assert.equal(empty.getBeatmatch(first.url), undefined)
    assert.deepEqual(empty.getUpcoming(first.url, 5), [])
})
