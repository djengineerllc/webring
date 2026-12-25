const members = require('../../src/data/members.json')

const parseUrl = value => {
    try {
        return new URL(value)
    } catch {
        return null
    }
}

const getHost = url => url.host.replace(/^www\./, '')

// Browsers usually send only the origin of the referring page, so match on the
// host and use the path just to tell apart members that share one.
const getIndex = from => {
    const source = parseUrl(from)
    if (!source) return -1

    const sameHost = members
        .map((member, index) => ({ index, url: new URL(member.url) }))
        .filter(({ url }) => getHost(url) === getHost(source))
    const samePath = sameHost
        .filter(({ url }) => source.pathname.startsWith(url.pathname))
        .sort((a, b) => b.url.pathname.length - a.url.pathname.length)

    const match = samePath[0] || sameHost[0]
    return match ? match.index : -1
}

// The banner passes its page as ?from=, plain links rely on the referrer.
const getSource = event =>
    (event.queryStringParameters || {}).from || event.headers.referer

const getRandom = from => {
    const current = getIndex(from)
    const others = members.filter((member, index) => index !== current)
    return others[Math.floor(Math.random() * others.length)] || members[0]
}

// The member `offset` steps around the ring, or a random one for non-members.
const getByOffset = (from, offset) => {
    const index = getIndex(from)
    if (index === -1) return getRandom()

    const { length } = members
    return members[(((index + offset) % length) + length) % length]
}

// The members following this one, or the first ones for non-members.
const getUpcoming = (from, count) => {
    const index = getIndex(from)
    const total = Math.min(count, members.length - (index === -1 ? 0 : 1))
    return Array.from(
        { length: total },
        (_, step) => members[(index + 1 + step) % members.length]
    )
}

const redirect = site => ({
    statusCode: 303,
    headers: { Location: site.url },
    body: `redirecting to: ${site.url}`
})

const createOffsetHandler = offset => (event, context, callback) =>
    callback(null, redirect(getByOffset(getSource(event), offset)))

module.exports = {
    createOffsetHandler,
    getRandom,
    getSource,
    getUpcoming,
    redirect
}
