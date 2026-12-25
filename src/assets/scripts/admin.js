(() => {
    const status = document.getElementById('status')
    const signIn = document.getElementById('sign-in')
    const signOut = document.getElementById('sign-out')
    const queue = document.getElementById('queue')
    const template = document.getElementById('sign-up')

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
                status: response.status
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

    const addCard = signUp => {
        const card = template.content.cloneNode(true).querySelector('form')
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

        const act = async (route, body, done) => {
            const buttons = card.querySelectorAll('button')
            buttons.forEach(button => { button.disabled = true })
            say('Working…')
            try {
                await call(route, body)
                card.remove()
                say(`${done} ${showCount()}`)
            } catch (error) {
                buttons.forEach(button => { button.disabled = false })
                if (error.status === 401) return start()
                say(error.message)
            }
        }

        card.addEventListener('submit', event => {
            event.preventDefault()
            const member = Object.fromEntries(new FormData(card))
            act('accept', { id: signUp.id, member },
                `${member.title} is in. The ring republishes in a minute or two.`)
        })
        card.querySelector('[data-decline]').addEventListener('click', () => {
            if (!window.confirm(`Decline ${signUp.title || 'this site'}? They aren't told.`)) return
            act('decline', { id: signUp.id }, 'Declined.')
        })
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
        }
    }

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
