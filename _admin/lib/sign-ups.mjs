import { randomUUID } from 'node:crypto'

const MAX_LENGTH = 500
const FIELDS = {
    title: 'name',
    url: 'url',
    email: 'email',
    feed: 'feed',
    mixTitle: 'mix-title',
    mixUrl: 'mix-url',
    bpm: 'mix-bpm',
    key: 'mix-key'
}

export const isId = value => typeof value === 'string' && /^\d+-[0-9a-f-]{36}$/.test(value)

export const createSignUps = store => ({
    // Kept as sent. The owner corrects mistakes before accepting.
    async add(data) {
        const receivedAt = Date.now()
        const signUp = { receivedAt }
        for (const [field, input] of Object.entries(FIELDS)) {
            signUp[field] = String(data[input] ?? '').slice(0, MAX_LENGTH)
        }
        await store.setJSON(`${receivedAt}-${randomUUID()}`, signUp)
    },

    async list() {
        const { blobs } = await store.list()
        const signUps = await Promise.all(
            blobs.map(async ({ key }) => ({ ...(await store.get(key, { type: 'json' })), id: key }))
        )
        return signUps
            .filter(({ receivedAt }) => receivedAt)
            .sort((a, b) => a.receivedAt - b.receivedAt)
    },

    has: async id => (await store.get(id, { type: 'json' })) !== null,
    remove: id => store.delete(id)
})
