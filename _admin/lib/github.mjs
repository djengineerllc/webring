import { InputError, isSameSite } from './member.mjs'

const FILE = 'src/data/members.json'
const BRANCH = 'master'
const ATTEMPTS = 3

const describe = added =>
    added.length === 1
        ? `feat: add ${new URL(added[0].url).host} to the ring`
        : `feat: add ${added.length} sites to the ring\n\n${added.map(({ url }) => `- ${new URL(url).host}`).join('\n')}`

export const createRepo = ({ token, repo, fetch = globalThis.fetch }) => {
    const url = `https://api.github.com/repos/${repo}/contents/${FILE}`
    const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'crossfade-ring-admin'
    }

    return {
        // Commits all the members at once, so Netlify republishes the ring once.
        async addMembers(added) {
            if (!token) throw new Error('GITHUB_TOKEN is not set. See docs/admin.md')
            for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
                const current = await fetch(`${url}?ref=${BRANCH}`, { headers })
                if (!current.ok) throw new Error(`GitHub read failed: ${current.status}`)
                const { content, sha } = await current.json()
                const members = JSON.parse(Buffer.from(content, 'base64').toString('utf8'))

                added.forEach((member, index) => {
                    const others = [...members, ...added.slice(0, index)]
                    if (others.some(({ url }) => isSameSite(url, member.url))) {
                        throw new InputError('That site is already in the ring or this group.', index)
                    }
                })

                const updated = `${JSON.stringify([...members, ...added], null, 4)}\n`
                const saved = await fetch(url, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify({
                        message: describe(added),
                        content: Buffer.from(updated).toString('base64'),
                        branch: BRANCH,
                        sha
                    })
                })
                if (saved.ok) return
                // 409: the file changed since it was read, so read it again.
                if (saved.status !== 409) throw new Error(`GitHub write failed: ${saved.status}`)
            }
            throw new Error('GitHub write kept conflicting')
        }
    }
}
