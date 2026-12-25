# Admin page

`/admin/` is where the ring's owner accepts or declines sign-ups. Only the Google account in `ADMIN_EMAIL` can sign in.

- Each sign-up that passes Netlify's spam check is queued in Netlify Blobs by `_admin/sign-up.mjs`.
- **Accept** commits the member to `src/data/members.json` on `master`, and Netlify republishes the ring. The email address is never committed.
- **Decline** only removes the sign-up. Nobody is notified in either case.
- Tick several, or **Select All**, to accept or decline up to 50 at once. A group is accepted in one commit. If one has a problem, nothing is saved and the page marks which one.
- Both delete the queued copy. The original stays under Forms in Netlify until it is deleted there.
- Sign-ups sent before this page existed are only under Forms.

## Setup

1. **Google client ID.** On the [Clients page](https://console.cloud.google.com/auth/clients) of Google Cloud, create a client of type Web application. Under Authorized JavaScript origins, add `https://crossfade-ring.netlify.app`. No redirect address or client secret is needed.
2. **GitHub token.** Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the `webring` repository only, with Contents set to Read and write. When it expires, accepting stops working until it is replaced.
3. **Netlify settings.** In the project's environment variables, add these, then redeploy:

| Name | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | The client ID from step 1 |
| `ADMIN_EMAIL` | The owner's Google account |
| `SESSION_SECRET` | At least 32 random characters, such as from `openssl rand -hex 32` |
| `GITHUB_TOKEN` | The token from step 2 |

Mark `SESSION_SECRET` and `GITHUB_TOKEN` as secret. Never commit any of these.

Changing `SESSION_SECRET` signs everyone out. Sessions last 8 hours.
