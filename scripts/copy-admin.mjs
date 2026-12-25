// Netlify bundles these itself. netlify-lambda's webpack 4 can't read them.
import { copyFile } from 'node:fs/promises'

for (const name of ['admin.mjs', 'sign-up.mjs']) {
    await copyFile(`_admin/${name}`, `functions/${name}`)
}
