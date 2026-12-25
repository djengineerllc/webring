import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose'

const COOKIE = '__Host-ring-admin'
const SESSION_HOURS = 8
export const MIN_SECRET_LENGTH = 32

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))

const sameEmail = (a, b) =>
    typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase()

export const createAuth = ({ clientId, adminEmail, secret, keys = googleKeys }) => {
    if (secret.length < MIN_SECRET_LENGTH) {
        throw new Error(`SESSION_SECRET needs at least ${MIN_SECRET_LENGTH} characters`)
    }
    const sessionKey = new TextEncoder().encode(secret)

    return {
        // True only for a genuine Google token, issued to this site, for the owner.
        async isOwner(credential) {
            try {
                const { payload } = await jwtVerify(credential, keys, {
                    issuer: ['https://accounts.google.com', 'accounts.google.com'],
                    audience: clientId,
                    algorithms: ['RS256'],
                    requiredClaims: ['exp', 'email']
                })
                return payload.email_verified === true && sameEmail(payload.email, adminEmail)
            } catch (error) {
                console.warn(`sign-in refused: ${error.code || error.message}`)
                return false
            }
        },

        async createCookie() {
            const token = await new SignJWT({ email: adminEmail })
                .setProtectedHeader({ alg: 'HS256' })
                .setIssuedAt()
                .setExpirationTime(`${SESSION_HOURS}h`)
                .sign(sessionKey)
            return `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_HOURS * 3600}; HttpOnly; Secure; SameSite=Strict`
        },

        clearCookie: () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`,

        async hasSession(request) {
            const cookies = (request.headers.get('cookie') || '').split(/;\s*/)
            const cookie = cookies.find(entry => entry.startsWith(`${COOKIE}=`))
            if (!cookie) return false
            try {
                const { payload } = await jwtVerify(cookie.slice(COOKIE.length + 1), sessionKey, {
                    algorithms: ['HS256'],
                    requiredClaims: ['exp']
                })
                // Changing ADMIN_EMAIL also ends the old owner's sessions.
                return sameEmail(payload.email, adminEmail)
            } catch {
                return false
            }
        }
    }
}
