import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const keys = require('../../src/data/keys.json').map(key => key.camelot)

const isWebUrl = value => /^https?:$/.test(new URL(value).protocol)

for (const file of ['../../src/data/members.json', '../fixtures/members.json']) {
    test(`members in ${file} are complete`, () => {
        for (const { title, url, feed, mix } of require(file)) {
            assert.ok(title, 'title is missing')
            assert.ok(isWebUrl(url), `${title}: url`)
            assert.ok(feed === null || isWebUrl(feed), `${title}: feed`)
            assert.ok(mix.title, `${title}: mix.title`)
            assert.ok(isWebUrl(mix.url), `${title}: mix.url`)
            assert.ok(mix.bpm >= 40 && mix.bpm <= 250, `${title}: mix.bpm`)
            assert.ok(keys.includes(mix.key), `${title}: mix.key`)
        }
    })
}
