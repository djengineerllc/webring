// Copied to functions/ by the build. The ../_admin/ paths work from both places.
import { getStore } from '@netlify/blobs'
import { createSignUps } from '../_admin/lib/sign-ups.mjs'

// Netlify calls this for each sign-up that passes its spam check.
export default {
    formSubmitted: ({ data }) => createSignUps(getStore('sign-ups')).add(data)
}
