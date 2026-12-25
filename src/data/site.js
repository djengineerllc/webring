// Netlify sets URL to the site's public address during a build.
module.exports = { url: process.env.URL || 'http://localhost:8080' }
