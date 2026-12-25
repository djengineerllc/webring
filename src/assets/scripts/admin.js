(() => {
    const status = document.getElementById('status')
    const signIn = document.getElementById('sign-in')
    const signOut = document.getElementById('sign-out')
    const queue = document.getElementById('queue')
    const template = document.getElementById('sign-up')
    const group = document.getElementById('group')
    const selectAll = document.getElementById('select-all')
    const acceptSelected = document.getElementById('accept-selected')
    const declineSelected = document.getElementById('decline-selected')

    const say = message => {
        status.textContent = message
    }

    const call = async (route, body) => {
        const response = await fetch(`/admin/api/${route}`, body && {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) {
            throw Object.assign(new Error(result.error || 'Something went wrong.'), {
                status: response.status,
                id: result.id
            })
        }
        return result
    }

    const isWebUrl = value => {
        try {
            return /^https?:$/.test(new URL(value).protocol)
        } catch {
            return false
        }
    }

    const showCount = () => {
        const { length } = queue.children
        return length ? `${length} waiting.` : 'Nobody is waiting to join.'
    }

    const getCards = () => [...queue.children]
    const getBox = card => card.querySelector('[data-select]')
    const getSelected = () => getCards().filter(card => getBox(card).checked)
    const getName = card => card.elements.title.value || 'this site'

    const updateGroup = () => {
        const cards = getCards()
        const { length } = getSelected()
        group.hidden = cards.length < 2
        selectAll.checked = length > 0 && length === cards.length
        selectAll.indeterminate = length > 0 && length < cards.length
        acceptSelected.disabled = declineSelected.disabled = !length
        acceptSelected.textContent = length ? `Accept Selected (${length})` : 'Accept Selected'
        declineSelected.textContent = length ? `Decline Selected (${length})` : 'Decline Selected'
    }

    const lock = locked => {
        for (const control of document.querySelectorAll('.admin button, .admin input, .admin select')) {
            control.disabled = locked
        }
        if (!locked) updateGroup()
    }

    const showError = (card, message) => {
        card.querySelector('[data-error]').textContent = message
    }

    const act = async (cards, route, body, done) => {
        cards.forEach(card => showError(card, ''))
        lock(true)
        say('Working…')
        try {
            await call(route, body)
            cards.forEach(card => card.remove())
            say(`${done} ${showCount()}`)
        } catch (error) {
            if (error.status === 401) {
                lock(false)
                return start()
            }
            const card = cards.find(({ dataset }) => dataset.id === error.id)
            if (card) {
                showError(card, error.message)
                card.scrollIntoView({ block: 'center' })
            }
            say(card ? `Nothing was saved. Check ${getName(card)}.` : error.message)
        }
        lock(false)
    }

    const accept = cards => {
        // Points at the first field that needs fixing.
        if (!cards.every(card => card.reportValidity())) return
        const signUps = cards.map(card => ({
            id: card.dataset.id,
            member: Object.fromEntries(new FormData(card))
        }))
        const who = cards.length === 1 ? `${getName(cards[0])} is` : `${cards.length} sites are`
        return act(cards, 'accept', { signUps },
            `${who} in. The ring republishes in a minute or two.`)
    }

    const decline = cards => {
        const who = cards.length === 1 ? getName(cards[0]) : `${cards.length} sign-ups`
        if (!window.confirm(`Decline ${who}? Nobody is told.`)) return
        return act(cards, 'decline', { ids: cards.map(({ dataset }) => dataset.id) }, 'Declined.')
    }

    const addCard = signUp => {
        const card = template.content.cloneNode(true).querySelector('form')
        card.dataset.id = signUp.id
        for (const input of card.querySelectorAll('[name]')) {
            input.value = signUp[input.name] || ''
        }
        card.querySelector('[data-received]').textContent =
            `Sent ${new Date(signUp.receivedAt).toLocaleString()}`

        for (const name of ['url', 'mixUrl']) {
            const link = card.querySelector(`[data-link="${name}"]`)
            if (isWebUrl(signUp[name])) link.href = signUp[name]
        }
        if (signUp.email) {
            const link = card.querySelector('[data-link="email"]')
            link.href = `mailto:${encodeURIComponent(signUp.email)}`
            link.textContent = signUp.email
        }

        card.addEventListener('submit', event => {
            event.preventDefault()
            accept([card])
        })
        card.querySelector('[data-decline]').addEventListener('click', () => decline([card]))
        getBox(card).addEventListener('change', updateGroup)
        queue.append(card)
    }

    const loadGoogle = () => new Promise((resolve, reject) => {
        if (window.google) return resolve()
        const script = document.createElement('script')
        script.src = 'https://accounts.google.com/gsi/client'
        script.onload = resolve
        script.onerror = () => reject(new Error("Google sign-in didn't load."))
        document.head.append(script)
    })

    const showSignIn = async clientId => {
        await loadGoogle()
        google.accounts.id.initialize({
            client_id: clientId,
            callback: async ({ credential }) => {
                try {
                    await call('login', { credential })
                    await start()
                } catch (error) {
                    say(error.message)
                }
            }
        })
        signIn.replaceChildren()
        google.accounts.id.renderButton(signIn, { theme: 'outline', size: 'large' })
        signIn.hidden = false
        say('Sign in to see who wants to join.')
    }

    const start = async () => {
        queue.replaceChildren()
        try {
            const { clientId, signedIn } = await call('session')
            signIn.hidden = true
            signOut.hidden = !signedIn
            if (!signedIn) return await showSignIn(clientId)
            const { signUps } = await call('sign-ups')
            signUps.forEach(addCard)
            say(showCount())
        } catch (error) {
            say(error.message)
        } finally {
            updateGroup()
        }
    }

    selectAll.addEventListener('change', () => {
        getCards().forEach(card => { getBox(card).checked = selectAll.checked })
        updateGroup()
    })
    acceptSelected.addEventListener('click', () => accept(getSelected()))
    declineSelected.addEventListener('click', () => decline(getSelected()))

    signOut.addEventListener('click', async () => {
        try {
            await call('logout', {})
            if (window.google) google.accounts.id.disableAutoSelect()
            await start()
        } catch (error) {
            say(error.message)
        }
    })

    start()
})()
