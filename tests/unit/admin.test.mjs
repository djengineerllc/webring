// Runs the admin functions' logic with a stand-in store, GitHub and Google key.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SignJWT, generateKeyPair } from 'jose'
import { createAuth } from '../../_admin/lib/auth.mjs'
import { createHandler } from '../../_admin/lib/handler.mjs'
import { createRepo } from '../../_admin/lib/github.mjs'
import { createSignUps } from '../../_admin/lib/sign-ups.mjs'

const SITE = 'https://ring.example'
const OWNER = 'owner@example.com'
const CLIENT = 'client-id'
const SECRET = 'x'.repeat(32)

const google = await generateKeyPair('RS256')
const stranger = await generateKeyPair('RS256')

const createToken = ({
    key = google.privateKey,
    issuer = 'https://accounts.google.com',
    audience = CLIENT,
    expires = '1h',
    ...claims
} = {}) =>
    new SignJWT({ email: OWNER, email_verified: true, ...claims })
        .setProtectedHeader({ alg: 'RS256' })
        .setIssuer(issuer)
        .setAudience(audience)
        .setExpirationTime(expires)
        .sign(key)

const createStore = () => {
    const entries = new Map()
    return {
        entries,
        setJSON: async (key, value) => void entries.set(key, structuredClone(value)),
        get: async key => entries.get(key) ?? null,
        delete: async key => void entries.delete(key),
        list: async () => ({ blobs: [...entries.keys()].map(key => ({ key })) })
    }
}

const createGitHub = (members, { conflicts = 0, status } = {}) => {
    const commits = []
    const fetch = async (url, { method = 'GET', body } = {}) => {
        if (method === 'GET') {
            const content = Buffer.from(JSON.stringify(members)).toString('base64')
            return Response.json({ content, sha: 'abc' })
        }
        if (status) return new Response('', { status })
        if (conflicts-- > 0) return new Response('', { status: 409 })
        const commit = JSON.parse(body)
        commits.push({ ...commit, members: JSON.parse(Buffer.from(commit.content, 'base64')) })
        return Response.json({})
    }
    return { commits, repo: createRepo({ token: 't', repo: 'o/r', fetch }) }
}

const form = {
    name: 'Example Remixes',
    url: 'https://remixes.example/',
    email: 'dj@remixes.example',
    feed: '',
    'mix-title': 'Late Night',
    'mix-url': 'https://remixes.example/late',
    'mix-bpm': '124',
    'mix-key': '8A',
    bot: 'ignored'
}
const member = {
    title: 'Example Remixes',
    url: 'https://remixes.example/',
    feed: '',
    mixTitle: 'Late Night',
    mixUrl: 'https://remixes.example/late',
    bpm: '124',
    key: '8A'
}
const existing = {
    title: 'First',
    url: 'https://www.first.example/',
    feed: null,
    mix: { title: 'One', url: 'https://first.example/1', bpm: 120, key: '1A' }
}

const setUp = async (options = {}) => {
    const store = createStore()
    const signUps = createSignUps(store)
    const auth = createAuth({
        clientId: CLIENT, adminEmail: OWNER, secret: SECRET, keys: google.publicKey
    })
    const github = createGitHub([existing], options.github)
    const handle = createHandler({ clientId: CLIENT, auth, signUps, repo: github.repo })
    const cookie = (await auth.createCookie()).split(';')[0]

    const send = (route, { body, headers = {}, signedIn = true, origin = SITE } = {}) =>
        handle(new Request(`${SITE}/admin/api/${route}`, {
            method: body ? 'POST' : 'GET',
            headers: { ...(signedIn && { cookie }), ...(body && { origin }), ...headers },
            body: body && JSON.stringify(body)
        }))

    await signUps.add(form)
    const [{ id }] = await signUps.list()
    return { store, github, send, id }
}

test('the owner signs in with Google and gets a locked-down cookie', async () => {
    const { send } = await setUp()
    const login = await send('login', { signedIn: false, body: { credential: await createToken() } })
    assert.equal(login.status, 200)
    const cookie = login.headers.get('set-cookie')
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(cookie.includes(flag))

    const headers = { cookie: cookie.split(';')[0] }
    assert.equal((await send('sign-ups', { signedIn: false, headers })).status, 200)
})

const refused = {
    'another Google account': { email: 'someone@example.com' },
    'an unverified email': { email_verified: false },
    'a token for another app': { audience: 'other-app' },
    'a token from another issuer': { issuer: 'https://evil.example' },
    'an expired token': { expires: '-1m' },
    'a forged signature': { key: stranger.privateKey }
}
for (const [name, options] of Object.entries(refused)) {
    test(`sign-in refuses ${name}`, async () => {
        const { send } = await setUp()
        const credential = await createToken(options)
        const response = await send('login', { signedIn: false, body: { credential } })
        assert.equal(response.status, 403)
        assert.equal(response.headers.get('set-cookie'), null)
    })
}

test('sign-in refuses a missing token', async () => {
    const { send } = await setUp()
    assert.equal((await send('login', { signedIn: false, body: {} })).status, 403)
})

test('nothing is readable or writable without a valid session', async () => {
    const { store, github, send, id } = await setUp()
    const otherAuth = createAuth({ clientId: CLIENT, adminEmail: OWNER, secret: 'y'.repeat(32) })
    const forged = (await otherAuth.createCookie()).split(';')[0]

    for (const headers of [{}, { cookie: forged }, { cookie: '__Host-ring-admin=nonsense' }]) {
        const options = { signedIn: false, headers }
        assert.equal((await send('sign-ups', options)).status, 401)
        assert.equal((await send('accept', { ...options, body: { signUps: [{ id, member }] } })).status, 401)
        assert.equal((await send('decline', { ...options, body: { ids: [id] } })).status, 401)
    }
    assert.equal(store.entries.size, 1)
    assert.equal(github.commits.length, 0)
})

test("another site cannot act with the owner's session", async () => {
    const { github, send, id } = await setUp()
    const response = await send('accept', { origin: 'https://evil.example', body: { signUps: [{ id, member }] } })
    assert.equal(response.status, 403)
    assert.equal(github.commits.length, 0)
})

test('the queue shows the sign-up without unknown fields', async () => {
    const { send, id } = await setUp()
    const { signUps: [signUp] } = await (await send('sign-ups')).json()
    assert.equal(signUp.id, id)
    assert.equal(signUp.email, 'dj@remixes.example')
    assert.equal('bot' in signUp, false)
})

test('accepting adds the member after the others and clears the sign-up', async () => {
    const { store, github, send, id } = await setUp()
    assert.equal((await send('accept', { body: { signUps: [{ id, member }] } })).status, 200)
    const [commit] = github.commits
    assert.deepEqual(commit.members, [existing, {
        title: 'Example Remixes',
        url: 'https://remixes.example/',
        feed: null,
        mix: { title: 'Late Night', url: 'https://remixes.example/late', bpm: 124, key: '8A' }
    }])
    assert.equal(commit.branch, 'master')
    assert.equal(commit.sha, 'abc')
    assert.equal(JSON.stringify(commit.members).includes('dj@'), false)
    assert.equal(store.entries.size, 0)
})

test('accepting retries when members.json changed meanwhile', async () => {
    const { github, send, id } = await setUp({ github: { conflicts: 1 } })
    assert.equal((await send('accept', { body: { signUps: [{ id, member }] } })).status, 200)
    assert.equal(github.commits.length, 1)
})

test('a failed save keeps the sign-up', async () => {
    const { store, send, id } = await setUp({ github: { status: 403 } })
    assert.equal((await send('accept', { body: { signUps: [{ id, member }] } })).status, 502)
    assert.equal(store.entries.size, 1)
})

const invalid = {
    'a script address': { url: 'javascript:alert(1)' },
    'a site already in the ring': { url: 'https://first.example' },
    'an empty name': { title: ' ' },
    'an impossible BPM': { bpm: '999' },
    'a missing BPM': { bpm: '' },
    'an unknown key': { key: '13A' }
}
for (const [name, change] of Object.entries(invalid)) {
    test(`accepting refuses ${name}`, async () => {
        const { store, github, send, id } = await setUp()
        const response = await send('accept', { body: { signUps: [{ id, member: { ...member, ...change } }] } })
        assert.equal(response.status, 400)
        assert.equal(github.commits.length, 0)
        assert.equal(store.entries.size, 1)
    })
}

const setUpGroup = async () => {
    const context = await setUp()
    await createSignUps(context.store).add({ ...form, name: 'Second' })
    const second = { ...member, title: 'Second', url: 'https://second.example/' }
    const [a, b] = [...context.store.entries.keys()]
    return { ...context, list: [{ id: a, member }, { id: b, member: second }] }
}

test('accepting a group saves everyone in one commit', async () => {
    const { store, github, send, list } = await setUpGroup()
    assert.equal((await send('accept', { body: { signUps: list } })).status, 200)
    assert.equal(github.commits.length, 1)
    assert.deepEqual(github.commits[0].members.map(({ title }) => title), ['First', 'Example Remixes', 'Second'])
    assert.match(github.commits[0].message, /^feat: add 2 sites to the ring/)
    assert.equal(store.entries.size, 0)
})

const badSecond = {
    'an invalid sign-up': { bpm: '999' },
    'the same site twice': { url: 'https://www.remixes.example' },
    'a site already in the ring': { url: 'https://first.example' }
}
for (const [name, change] of Object.entries(badSecond)) {
    test(`a group with ${name} saves nothing and says which one`, async () => {
        const { store, github, send, list } = await setUpGroup()
        Object.assign(list[1].member, change)
        const response = await send('accept', { body: { signUps: list } })
        assert.equal(response.status, 400)
        assert.equal((await response.json()).id, list[1].id)
        assert.equal(github.commits.length, 0)
        assert.equal(store.entries.size, 2)
    })
}

test('declining a group removes only those', async () => {
    const { store, github, send, list } = await setUpGroup()
    await createSignUps(store).add({ ...form, name: 'Third' })
    assert.equal((await send('decline', { body: { ids: list.map(({ id }) => id) } })).status, 200)
    assert.deepEqual([...store.entries.values()].map(({ title }) => title), ['Third'])
    assert.equal(github.commits.length, 0)
})

test('empty, repeated or oversized groups are refused', async () => {
    const { store, send, id } = await setUp()
    for (const ids of [undefined, [], [id, id], ['../other'], Array(51).fill(id)]) {
        assert.equal((await send('decline', { body: { ids } })).status, 400)
    }
    assert.equal(store.entries.size, 1)
})

test('declining removes the sign-up without touching the ring', async () => {
    const { store, github, send, id } = await setUp()
    assert.equal((await send('decline', { body: { ids: [id] } })).status, 200)
    assert.equal(store.entries.size, 0)
    assert.equal(github.commits.length, 0)
})

test('the built functions load, and refuse to run without good settings', async t => {
    const admin = await import('../../functions/admin.mjs')
    const signUp = await import('../../functions/sign-up.mjs')
    assert.equal(admin.config.path, '/admin/api/*')
    assert.equal(typeof signUp.default.formSubmitted, 'function')

    const settings = {
        GOOGLE_CLIENT_ID: CLIENT, ADMIN_EMAIL: OWNER, SESSION_SECRET: 'short', GITHUB_TOKEN: 't'
    }
    t.after(() => Object.keys(settings).forEach(name => delete process.env[name]))
    const request = () => new Request(`${SITE}/admin/api/session`)
    assert.equal((await admin.default(request())).status, 503)
    Object.assign(process.env, settings)
    assert.equal((await admin.default(request())).status, 503)
})
