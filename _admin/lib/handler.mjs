import { SetupError } from './github.mjs'
import { InputError, readMember } from './member.mjs'
import { isId } from './sign-ups.mjs'

const MAX_GROUP = 50
// Given by hand under Identity in Netlify. Signing up doesn't grant it.
const OWNER_ROLE = 'admin'

const reply = (status, body) =>
    new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        }
    })

const readBody = async request => {
    try {
        return (await request.json()) || {}
    } catch {
        throw new InputError('The request was not valid.')
    }
}

export const createHandler = ({ getUser, signUps, repo }) => {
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

    const routes = {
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
            const user = await getUser()
            if (!user) return reply(401, { error: 'Sign in first.' })
            if (!user.roles?.includes(OWNER_ROLE)) {
                return reply(403, { error: `${user.email} can't manage this ring.` })
            }
            if (!Object.hasOwn(routes, route)) return reply(404, { error: 'Not found.' })
            return await routes[route](request)
        } catch (error) {
            if (error instanceof InputError) return reply(400, { error: error.message })
            console.error(error)
            if (error instanceof SetupError) return reply(502, { error: error.message })
            return reply(502, { error: 'Something went wrong. Check the function log in Netlify.' })
        }
    }
}
