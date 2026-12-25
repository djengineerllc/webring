## Adding your site

To join the ring, add your site to the end of `src/data/members.json` with:

* Name and URL of your site
* URL of your RSS feed (or `null`)
* Your featured mix: title, URL, BPM and key in Camelot notation (`8A` is A minor; see `src/data/keys.json`)

Example:

```json
{
    "title": "Frank's awesome site",
    "url": "https://www.franks-awesome-site.org",
    "feed": null,
    "mix": {
        "title": "Late Night Mix",
        "url": "https://www.franks-awesome-site.org/late-night",
        "bpm": 124,
        "key": "8A"
    }
}
```
