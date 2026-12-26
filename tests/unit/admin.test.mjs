// Runs the admin functions' logic with a stand-in store, GitHub and signed-in user.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../../_admin/lib/handler.mjs'
import { createRepo } from '../../_admin/lib/github.mjs'
import { createSignUps } from '../../_admin/lib/sign-ups.mjs'

const SITE = 'https://ring.example'
const owner = { email: 'owner@example.com', roles: ['admin'] }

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

// Acts like the real repository: master only changes by merging a pull request.
const createGitHub = (members, { conflicts = 0, deny = {} } = {}) => {
    const commits = []
    const branches = new Map([['master', members]])
    const pulls = []
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64')

    const routes = {
        'GET git/ref/heads/master': () => ({ object: { sha: 'base' } }),
        'GET contents/src/data/members.json': () => ({ content: encode(branches.get('master')), sha: 'file' }),
        'POST git/refs': ({ ref }) => {
            branches.set(ref.replace('refs/heads/', ''), null)
            return {}
        },
        'PUT contents/src/data/members.json': ({ branch, content }) => {
            if (branch === 'master' || !branches.has(branch)) return 409
            branches.set(branch, JSON.parse(Buffer.from(content, 'base64')))
            return { commit: { sha: `head-${branch}` } }
        },
        'POST pulls': pull => ({ number: pulls.push(pull) }),
        'PUT pulls/merge': ({ sha }, number) => {
            const pull = pulls[number - 1]
            if (conflicts-- > 0) return 409
            assert.equal(sha, `head-${pull.head}`)
            branches.set('master', branches.get(pull.head))
            commits.push({ title: pull.title, members: branches.get('master') })
            return {}
        },
        'DELETE branch': (body, name) => {
            branches.delete(name)
            return {}
        }
    }

    const fetch = async (url, { method, body }) => {
        const path = new URL(url).pathname.replace('/repos/o/r/', '')
        const [, number] = path.match(/^pulls\/(\d+)\/merge$/) || []
        const [, branch] = path.match(/^git\/refs\/heads\/(.+)$/) || []
        const route = number ? 'PUT pulls/merge' : branch ? 'DELETE branch' : `${method} ${path}`
        assert.ok(routes[route], `unexpected call: ${route}`)
        const result = deny[route] || routes[route](body && JSON.parse(body), number || branch)
        return typeof result === 'number'
            ? new Response('{}', { status: result })
            : Response.json(result)
    }
    const repo = createRepo({ token: 't', repo: 'o/r', fetch, pause: async () => {} })
    return { commits, branches, pulls, repo }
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
    const github = createGitHub([existing], options.github)

    const send = (route, { body, user = owner, origin = SITE } = {}) =>
        createHandler({ getUser: async () => user, signUps, repo: github.repo })(new Request(`${SITE}/admin/api/${route}`, {
            method: body ? 'POST' : 'GET',
            headers: body && { origin },
            body: body && JSON.stringify(body)
        }))

    await signUps.add(form)
    const [{ id }] = await signUps.list()
    return { store, github, send, id }
}

const strangers = {
    'nobody signed in': [null, 401],
    'a user without the role': [{ email: 'someone@example.com' }, 403],
    'a user with another role': [{ email: 'someone@example.com', roles: ['member'] }, 403]
}
for (const [name, [user, status]] of Object.entries(strangers)) {
    test(`${name} cannot read or change anything`, async () => {
        const { store, github, send, id } = await setUp()
        assert.equal((await send('sign-ups', { user })).status, status)
        assert.equal((await send('accept', { user, body: { signUps: [{ id, member }] } })).status, status)
        assert.equal((await send('decline', { user, body: { ids: [id] } })).status, status)
        assert.equal(store.entries.size, 1)
        assert.equal(github.commits.length, 0)
    })
}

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
    assert.equal(commit.title, 'feat: add remixes.example to the ring')
    assert.deepEqual([...github.branches.keys()], ['master'])
    assert.equal(JSON.stringify(commit.members).includes('dj@'), false)
    assert.equal(store.entries.size, 0)
})

for (const conflicts of [1, 5]) {
    test(`accepting survives ${conflicts} refused merges`, async () => {
        const { github, send, id } = await setUp({ github: { conflicts } })
        assert.equal((await send('accept', { body: { signUps: [{ id, member }] } })).status, 200)
        assert.equal(github.commits.length, 1)
        assert.deepEqual([...github.branches.keys()], ['master'])
    })
}

const failures = {
    'an expired token': [{ 'GET git/ref/heads/master': 401 }, /expired/],
    'a token that cannot write': [{ 'POST git/refs': 403 }, /Contents and Pull requests/],
    'a token that cannot open pull requests': [{ 'POST pulls': 403 }, /Contents and Pull requests/],
    'a merge that is never allowed': [{ 'PUT pulls/merge': 405 }, /rules on master/]
}
for (const [name, [deny, message]] of Object.entries(failures)) {
    test(`${name} is explained, keeps the sign-up and leaves no branch`, async () => {
        const { store, github, send, id } = await setUp({ github: { deny } })
        const response = await send('accept', { body: { signUps: [{ id, member }] } })
        assert.equal(response.status, 502)
        assert.match((await response.json()).error, message)
        assert.equal(store.entries.size, 1)
        assert.equal(github.commits.length, 0)
        assert.deepEqual([...github.branches.keys()], ['master'])
    })
}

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
    assert.equal(github.commits[0].title, 'feat: add 2 sites to the ring')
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

test('accepting without a GitHub token fails and keeps the sign-up', async () => {
    const { store } = await setUp()
    const signUps = createSignUps(store)
    const repo = createRepo({ token: undefined, repo: 'o/r', fetch: () => assert.fail('called GitHub') })
    const [{ id }] = await signUps.list()
    const response = await createHandler({ getUser: async () => owner, signUps, repo })(
        new Request(`${SITE}/admin/api/accept`, {
            method: 'POST', headers: { origin: SITE }, body: JSON.stringify({ signUps: [{ id, member }] })
        })
    )
    assert.equal(response.status, 502)
    assert.equal(store.entries.size, 1)
})

test('the built functions load', async () => {
    const admin = await import('../../functions/admin.mjs')
    const signUp = await import('../../functions/sign-up.mjs')
    assert.equal(admin.config.path, '/admin/api/*')
    assert.equal(typeof admin.default, 'function')
    assert.equal(typeof signUp.default.formSubmitted, 'function')
})
