import js from '@eslint/js'
import globals from 'globals'

export default [
    { ignores: ['dist/', 'functions/', 'test-results/', 'playwright-report/'] },
    js.configs.recommended,
    {
        files: ['**/*.js'],
        languageOptions: { sourceType: 'commonjs', globals: globals.node }
    },
    {
        files: ['src/assets/scripts/sign-in-return.js'],
        languageOptions: { sourceType: 'script', globals: globals.browser }
    },
    {
        files: ['**/*.mjs'],
        languageOptions: { globals: globals.node }
    },
    {
        files: ['src/assets/scripts/admin.mjs'],
        languageOptions: { globals: globals.browser }
    }
]
