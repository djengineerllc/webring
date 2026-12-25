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
        files: ['src/assets/scripts/admin.js'],
        languageOptions: { sourceType: 'script', globals: { ...globals.browser, google: 'readonly' } }
    },
    {
        files: ['**/*.mjs'],
        languageOptions: { globals: globals.node }
    }
]
