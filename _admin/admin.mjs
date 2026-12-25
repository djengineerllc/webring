// Copied to functions/ by the build. The ../_admin/ paths work from both places.
import { getStore } from '@netlify/blobs'
import { MIN_SECRET_LENGTH, createAuth } from '../_admin/lib/auth.mjs'
import { createRepo } from '../_admin/lib/github.mjs'
import { createHandler } from '../_admin/lib/handler.mjs'
import { createSignUps } from '../_admin/lib/sign-ups.mjs'

const REPO = 'djengineerllc/webring'
const SETTINGS = ['GOOGLE_CLIENT_ID', 'ADMIN_EMAIL', 'SESSION_SECRET', 'GITHUB_TOKEN']

export default async request => {
    const missing = SETTINGS.filter(name => !process.env[name])
    if (missing.length || process.env.SESSION_SECRET.length < MIN_SECRET_LENGTH) {
        console.error(`check these settings: ${missing.join(', ') || 'SESSION_SECRET is too short'}`)
        return Response.json(
            { error: 'The admin page is not set up yet. See docs/admin.md.' },
            { status: 503, headers: { 'Cache-Control': 'no-store' } }
        )
    }

    const { GOOGLE_CLIENT_ID, ADMIN_EMAIL, SESSION_SECRET, GITHUB_TOKEN } = process.env
    const handle = createHandler({
        clientId: GOOGLE_CLIENT_ID,
        auth: createAuth({
            clientId: GOOGLE_CLIENT_ID,
            adminEmail: ADMIN_EMAIL,
            secret: SESSION_SECRET
        }),
        signUps: createSignUps(getStore({ name: 'sign-ups', consistency: 'strong' })),
        repo: createRepo({ token: GITHUB_TOKEN, repo: REPO })
    })
    return handle(request)
}

export const config = { path: '/admin/api/*' }
