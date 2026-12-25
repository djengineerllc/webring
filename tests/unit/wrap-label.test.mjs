import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const wrapLabel = createRequire(import.meta.url)('../../lib/wrap-label.js')

test('short names stay on one line', () => {
    assert.deepEqual(wrapLabel('Example Remixes'), ['Example Remixes'])
})

test('long names wrap between words', () => {
    assert.deepEqual(wrapLabel("DJ Engineer's Control Room"), [
        "DJ Engineer's",
        'Control Room'
    ])
})

test('names too long for two lines end in an ellipsis', () => {
    assert.deepEqual(wrapLabel('The Late Night Mashup And Remix Laboratory'), [
        'The Late Night',
        'Mashup And Remix…'
    ])
})

test('a single long word is cut to fit', () => {
    assert.deepEqual(wrapLabel('supercalifragilisticmixes.example'), [
        'supercalifragilis…'
    ])
})
