import { InputError, readMember } from './member.mjs'
import { isId } from './sign-ups.mjs'

const MAX_GROUP = 50

const reply = (status, body, headers = {}) =>
    new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...headers
        }
    })

const readBody = async request => {
    try {
        return (await request.json()) || {}
    } catch {
        throw new InputError('The request was not valid.')
    }
}

export const createHandler = ({ clientId, auth, signUps, repo }) => {
    const readGroup = (list, getId) => {
        if (!Array.isArray(list) || !list.length || list.length > MAX_GROUP) {
            throw new InputError(`Pick 1 to ${MAX_GROUP} sign-ups.`)
        }
        const ids = list.map(getId)
        if (!ids.every(isId) || new Set(ids).size !== ids.length) {
            throw new InputError('The request was not valid.')
        }
        return ids
    }

    const removeAll = ids => Promise.all(ids.map(id => signUps.remove(id)))

    // All or nothing: one bad sign-up stops the group before anything is saved.
    const readMembers = async (list, ids) => {
        const members = []
        for (const [index, { member }] of list.entries()) {
            try {
                members.push(readMember(member))
            } catch (error) {
                if (error instanceof InputError) error.index = index
                throw error
            }
            if (!(await signUps.has(ids[index]))) {
                throw new InputError('That sign-up is gone. Reload the page.', index)
            }
        }
        return members
    }

    const open = {
        'GET session': async request =>
            reply(200, { clientId, signedIn: await auth.hasSession(request) }),

        'POST login': async request => {
            const { credential } = await readBody(request)
            if (!(await auth.isOwner(credential))) {
                return reply(403, { error: "That Google account can't manage this ring." })
            }
            return reply(200, {}, { 'Set-Cookie': await auth.createCookie() })
        },

        'POST logout': async () => reply(200, {}, { 'Set-Cookie': auth.clearCookie() })
    }

    const ownerOnly = {
        'GET sign-ups': async () => reply(200, { signUps: await signUps.list() }),

        'POST accept': async request => {
            const { signUps: list } = await readBody(request)
            const ids = readGroup(list, signUp => signUp?.id)
            try {
                await repo.addMembers(await readMembers(list, ids))
            } catch (error) {
                if (!(error instanceof InputError) || error.index === undefined) throw error
                return reply(400, { error: error.message, id: ids[error.index] })
            }
            await removeAll(ids)
            return reply(200, {})
        },

        'POST decline': async request => {
            const { ids } = await readBody(request)
            await removeAll(readGroup(ids, id => id))
            return reply(200, {})
        }
    }

    return async request => {
        const { origin, pathname } = new URL(request.url)
        const route = `${request.method} ${pathname.replace(/^\/admin\/api\//, '')}`

        // Other sites must not be able to act with the owner's session.
        if (request.method !== 'GET' && request.headers.get('origin') !== origin) {
            return reply(403, { error: 'Wrong origin.' })
        }
        try {
            if (Object.hasOwn(open, route)) return await open[route](request)
            if (!(await auth.hasSession(request))) return reply(401, { error: 'Sign in first.' })
            if (Object.hasOwn(ownerOnly, route)) return await ownerOnly[route](request)
            return reply(404, { error: 'Not found.' })
        } catch (error) {
            if (error instanceof InputError) return reply(400, { error: error.message })
            console.error(error)
            return reply(502, { error: 'Something went wrong. Check the function log in Netlify.' })
        }
    }
}
