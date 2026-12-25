const { getClash } = require('./beatmatch')

const parseUrl = value => {
    try {
        return new URL(value)
    } catch {
        return null
    }
}

const getHost = url => url.host.replace(/^www\./, '')

module.exports = members => {
    // Browsers usually send only the origin of the referring page, so match on
    // the host and use the path just to tell apart members that share one.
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

    // Any member but the current one, unless it is alone in the ring.
    const getRandom = from => {
        const current = getIndex(from)
        const others = members.filter((member, index) => index !== current)
        const pick = Math.floor(Math.random() * others.length)
        return others[pick] || members[current]
    }

    // The member `offset` steps around the ring, or a random one for
    // non-members. Undefined when the ring is empty.
    const getByOffset = (from, offset) => {
        const index = getIndex(from)
        if (index === -1) return getRandom()

        const { length } = members
        return members[(((index + offset) % length) + length) % length]
    }

    // The member whose mix blends best with this one's, or a random one for
    // non-members. The next member around the ring wins a tie.
    const getBeatmatch = from => {
        const index = getIndex(from)
        if (index === -1) return getRandom()

        const current = members[index]
        return [...members.slice(index + 1), ...members.slice(0, index)].reduce(
            (best, member) =>
                getClash(current.mix, member.mix) <
                getClash(current.mix, best.mix)
                    ? member
                    : best,
            members[(index + 1) % members.length]
        )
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

    return { getBeatmatch, getByOffset, getRandom, getUpcoming }
}
