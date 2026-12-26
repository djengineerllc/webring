// Netlify's invite emails, and some sign-ins, land on the home page.
// Hand them over to the admin page, which knows what to do with them.
if (/[#&](invite_token|access_token|error_description)=/.test(location.hash)) {
    location.replace(`/admin/${location.hash}`)
}
