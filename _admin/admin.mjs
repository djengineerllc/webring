// Copied to functions/ by the build. The ../_admin/ paths work from both places.
import { getStore } from '@netlify/blobs'
import { getUser } from '@netlify/identity'
import { createRepo } from '../_admin/lib/github.mjs'
import { createHandler } from '../_admin/lib/handler.mjs'
import { createSignUps } from '../_admin/lib/sign-ups.mjs'

const REPO = 'djengineerllc/webring'

export default async request => {
    const handle = createHandler({
        getUser,
        signUps: createSignUps(getStore({ name: 'sign-ups', consistency: 'strong' })),
        repo: createRepo({ token: process.env.GITHUB_TOKEN, repo: REPO })
    })
    return handle(request)
}

export const config = { path: '/admin/api/*' }
