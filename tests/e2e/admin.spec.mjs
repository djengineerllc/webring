import { test, expect } from '@playwright/test'

const signUp = {
    id: '1-a',
    receivedAt: 1798236000000,
    title: '<img src=x onerror=alert(1)>',
    url: 'https://remixes.example/',
    email: 'dj@remixes.example',
    feed: '',
    mixTitle: 'Late Night',
    mixUrl: 'javascript:alert(1)',
    bpm: '124',
    key: '8A'
}

// Stands in for the functions and for Google's button.
const mockAdmin = async (page, { signedIn }) => {
    const calls = []
    await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({
        contentType: 'text/javascript',
        body: `window.google = { accounts: { id: {
            initialize: options => { window.signIn = options.callback },
            renderButton: element => {
                const button = document.createElement('button')
                button.textContent = 'Sign in with Google'
                button.onclick = () => window.signIn({ credential: 'token' })
                element.append(button)
            },
            disableAutoSelect() {}
        } } }`
    }))
    await page.route('**/admin/api/*', async route => {
        const name = route.request().url().split('/').pop()
        const body = route.request().postDataJSON()
        if (body) calls.push([name, body])
        if (name === 'login') signedIn = true
        if (name === 'logout') signedIn = false
        await route.fulfill({ json: { clientId: 'client', signedIn, signUps: [signUp] } })
    })
    await page.goto('/admin/')
    return calls
}

test('signing in shows the queue, and signing out hides it', async ({ page }) => {
    const calls = await mockAdmin(page, { signedIn: false })
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)

    await page.getByRole('button', { name: 'Sign in with Google' }).click()
    await expect(page.getByRole('status')).toHaveText('1 waiting.')
    expect(calls).toEqual([['login', { credential: 'token' }]])

    await page.getByRole('button', { name: 'Sign Out' }).click()
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
})

test('the owner can fix a sign-up and accept it', async ({ page }) => {
    const calls = await mockAdmin(page, { signedIn: true })
    await expect(page.getByLabel('Site Name:')).toHaveValue(signUp.title)
    await expect(page.locator('[data-link="mixUrl"]')).not.toHaveAttribute('href')

    await page.getByLabel('Site Name:').fill('Example Remixes')
    await page.getByLabel('Mix URL:').fill('https://remixes.example/late')
    await page.getByRole('button', { name: 'Accept' }).click()
    await expect(page.getByRole('status')).toContainText('Example Remixes is in.')
    expect(calls[0][1]).toMatchObject({
        id: '1-a',
        member: { title: 'Example Remixes', bpm: '124', key: '8A' }
    })
    await expect(page.locator('.admin__sign-up')).toHaveCount(0)
})

test('declining asks first', async ({ page }) => {
    const calls = await mockAdmin(page, { signedIn: true })
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Decline' }).click()
    expect(calls).toEqual([])

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Decline' }).click()
    await expect(page.getByRole('status')).toContainText('Declined.')
    expect(calls).toEqual([['decline', { id: '1-a' }]])
})
