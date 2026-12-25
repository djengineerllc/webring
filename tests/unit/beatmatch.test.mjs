import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
    getClash,
    getKeySteps,
    getTempoShift
} = require('../../_lambda/common/beatmatch')
const createRing = require('../../_lambda/common/ring')
const members = require('../fixtures/members.json')

const member = (name, bpm, key) => ({
    url: `https://${name}.example/`,
    mix: { bpm, key }
})

test('key steps follow the Camelot wheel', () => {
    assert.equal(getKeySteps('8A', '8A'), 0)
    assert.equal(getKeySteps('8A', '9A'), 1)
    assert.equal(getKeySteps('8A', '8B'), 1)
    assert.equal(getKeySteps('12A', '1A'), 1)
    assert.equal(getKeySteps('1B', '7A'), 7)
})

test('half and double time count as the same tempo', () => {
    assert.equal(getTempoShift(87, 174), 0)
    assert.equal(getTempoShift(174, 87), 0)
    assert.ok(Math.abs(getTempoShift(100, 103) - 3) < 1e-9)
})

test('identical mixes do not clash', () => {
    assert.equal(getClash({ bpm: 124, key: '8A' }, { bpm: 124, key: '8A' }), 0)
})

test('beatmatch weighs tempo and key together', () => {
    const [booth, near, wrongKey, wrongTempo] = [
        member('booth', 124, '8A'),
        member('near', 126, '9A'),
        member('wrong-key', 124, '2B'),
        member('wrong-tempo', 150, '8A')
    ]
    const ring = createRing([booth, wrongKey, wrongTempo, near])
    assert.equal(ring.getBeatmatch(booth.url), near)
})

test('beatmatch finds half-time partners in the sample ring', () => {
    const find = name => members.find(({ title }) => title === name)
    const ring = createRing(members)
    const match = ring.getBeatmatch(find('Example Radio').url)
    assert.equal(match, find('Example Remixes'))
})

test('ties go to the next member and never to the current one', () => {
    const same = ['a', 'b', 'c'].map(name => member(name, 120, '5A'))
    const ring = createRing(same)
    assert.equal(ring.getBeatmatch(same[0].url), same[1])
    assert.equal(ring.getBeatmatch(same[2].url), same[0])
})

test('strangers get a random member', () => {
    const ring = createRing(members)
    assert.ok(members.includes(ring.getBeatmatch('https://stranger.example/')))
})
