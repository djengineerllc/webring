# Admin page

`/admin/` is where the ring's owner accepts or declines sign-ups. Sign-in is handled by Netlify Identity with Google, and only users with the `admin` role can see or change anything. The server checks the role on every request.

- Each sign-up that passes Netlify's spam check is queued in Netlify Blobs by `_admin/sign-up.mjs`.
- **Accept** adds the member to `src/data/members.json` through a pull request that it opens and merges by itself, because `master` only takes pull requests. Netlify then republishes the ring. If `master` ever requires approvals or passing checks, Accept will stop working. The email address is never committed.
- **Decline** only removes the sign-up. Nobody is notified in either case.
- Tick several, or **Select All**, to accept or decline up to 50 at once. A group is accepted in one pull request. If one has a problem, nothing is saved and the page marks which one.
- Both delete the queued copy. The original stays under Forms in Netlify until it is deleted there.
- Sign-ups sent before this page existed are only under Forms.

## Setup

In the ring's Netlify project:

1. Open **Identity** and enable it.
2. Under **Registration**, set the preference to **Invite only**, and add **Google** as an external provider with Netlify's default configuration.
3. Under **Users**, invite the owner's Google address. Then open that user and give them the role `admin`.
4. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for the `webring` repository only, with **Contents** and **Pull requests** both set to Read and write. Add it as the environment variable `GITHUB_TOKEN`, marked as secret, and redeploy. When it expires, accepting stops working until it is replaced.
5. Open `/admin/` and sign in with Google.

A role change takes effect at the next sign-in. To remove someone's access, delete the user under Identity.
