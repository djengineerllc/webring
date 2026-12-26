import { randomUUID } from 'node:crypto'
import { InputError, isSameSite } from './member.mjs'

const FILE = 'src/data/members.json'
const BASE = 'master'
const ATTEMPTS = 3
const MERGE_TRIES = 4
const MERGE_WAIT_MS = 1000

// Something the owner has to fix outside the form. Its message is safe to show.
export class SetupError extends Error {}

const HINTS = {
    401: 'GitHub refused the token. It may have expired: make a new GITHUB_TOKEN.',
    403: 'The GitHub token needs Contents and Pull requests, both set to Read and write.',
    404: 'The GitHub token cannot reach the webring repository.'
}

const describe = added =>
    added.length === 1
        ? `feat: add ${new URL(added[0].url).host} to the ring`
        : `feat: add ${added.length} sites to the ring`

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export const createRepo = ({ token, repo, fetch = globalThis.fetch, pause = wait }) => {
    const send = (method, path, body) =>
        fetch(`https://api.github.com/repos/${repo}/${path}`, {
            method,
            headers: {
                Accept: 'application/vnd.github+json',
                Authorization: `Bearer ${token}`,
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'crossfade-ring-admin'
            },
            body: body && JSON.stringify(body)
        })

    const call = async (method, path, body) => {
        const response = await send(method, path, body)
        if (response.ok) return response.json()
        const detail = `GitHub ${method} ${path.split('?')[0]} failed: ${response.status}`
        console.error(detail, await response.text())
        if (HINTS[response.status]) throw new SetupError(HINTS[response.status])
        throw new Error(detail)
    }

    // False when master moved on and the change has to be redone.
    const merge = async (number, sha) => {
        for (let tries = 1; tries <= MERGE_TRIES; tries++) {
            const path = `pulls/${number}/merge`
            const response = await send('PUT', path, { sha, merge_method: 'squash' })
            if (response.ok) return true
            // 405 and 409: GitHub may still be working out whether it can merge.
            if (![405, 409].includes(response.status)) {
                throw new Error(`GitHub merge failed: ${response.status}`)
            }
            console.warn(`merge try ${tries}: ${response.status}`, await response.text())
            if (tries < MERGE_TRIES) await pause(MERGE_WAIT_MS)
        }
        return false
    }

    // Deleting the branch also closes its pull request if it wasn't merged.
    const removeBranch = async branch => {
        try {
            await send('DELETE', `git/refs/heads/${branch}`)
        } catch (error) {
            console.warn(`could not delete ${branch}: ${error.message}`)
        }
    }

    const tryToAdd = async added => {
        const { object: { sha: start } } = await call('GET', `git/ref/heads/${BASE}`)
        const { content, sha } = await call('GET', `contents/${FILE}?ref=${start}`)
        const members = JSON.parse(Buffer.from(content, 'base64').toString('utf8'))

        added.forEach((member, index) => {
            const others = [...members, ...added.slice(0, index)]
            if (others.some(({ url }) => isSameSite(url, member.url))) {
                throw new InputError('That site is already in the ring or this group.', index)
            }
        })

        const branch = `ring-admin/${randomUUID()}`
        const title = describe(added)
        await call('POST', 'git/refs', { ref: `refs/heads/${branch}`, sha: start })
        try {
            const updated = `${JSON.stringify([...members, ...added], null, 4)}\n`
            const { commit } = await call('PUT', `contents/${FILE}`, {
                message: title,
                content: Buffer.from(updated).toString('base64'),
                branch,
                sha
            })
            const { number } = await call('POST', 'pulls', {
                title,
                head: branch,
                base: BASE,
                body: `Accepted on the admin page:\n\n${added.map(({ url }) => `- ${url}`).join('\n')}`
            })
            return await merge(number, commit.sha)
        } finally {
            await removeBranch(branch)
        }
    }

    return {
        // master only takes pull requests, so this opens one and merges it.
        // All the members go in together, so Netlify republishes the ring once.
        async addMembers(added) {
            if (!token) throw new SetupError('GITHUB_TOKEN is not set in Netlify.')
            for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
                if (await tryToAdd(added)) return
            }
            throw new SetupError("GitHub wouldn't merge the change. Check the rules on master.")
        }
    }
}
