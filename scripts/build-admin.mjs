import { copyFile } from 'node:fs/promises'
import { build } from 'esbuild'

// Netlify bundles these itself. netlify-lambda's webpack 4 can't read them.
for (const name of ['admin.mjs', 'sign-up.mjs']) {
    await copyFile(`_admin/${name}`, `functions/${name}`)
}

await build({
    entryPoints: ['src/assets/scripts/admin.mjs'],
    outfile: 'dist/assets/scripts/admin.js',
    bundle: true,
    minify: true,
    target: 'es2022',
    logLevel: 'warning'
})
