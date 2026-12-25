const MAX_TITLE = 80
const MAX_URL = 500
const KEY = /^(?:[1-9]|1[0-2])[AB]$/

// A problem the owner can fix in the form, so its message is safe to show.
// `index` says which sign-up in a group it is about.
export class InputError extends Error {
    constructor(message, index) {
        super(message)
        this.index = index
    }
}

const readTitle = (value, label) => {
    const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
    if (!text || text.length > MAX_TITLE) {
        throw new InputError(`${label} needs 1 to ${MAX_TITLE} characters.`)
    }
    return text
}

const readUrl = (value, label) => {
    let url
    try {
        url = new URL(value)
    } catch {
        throw new InputError(`${label} is not a full web address.`)
    }
    if (!/^https?:$/.test(url.protocol) || url.username || url.href.length > MAX_URL) {
        throw new InputError(`${label} has to be a plain http or https address.`)
    }
    return url.href
}

export const readMember = input => {
    const bpm = Number(input?.bpm)
    if (!(bpm >= 40 && bpm <= 250)) throw new InputError('BPM has to be between 40 and 250.')
    if (!KEY.test(input.key)) throw new InputError('Key has to be in Camelot notation, like 8A.')

    return {
        title: readTitle(input.title, 'Site name'),
        url: readUrl(input.url, 'Site URL'),
        feed: input.feed ? readUrl(input.feed, 'RSS feed URL') : null,
        mix: {
            title: readTitle(input.mixTitle, 'Mix title'),
            url: readUrl(input.mixUrl, 'Mix URL'),
            bpm,
            key: input.key
        }
    }
}

const getAddress = value => {
    const { host, pathname } = new URL(value)
    return host.replace(/^www\./, '') + pathname.replace(/\/+$/, '')
}

export const isSameSite = (a, b) => getAddress(a) === getAddress(b)
