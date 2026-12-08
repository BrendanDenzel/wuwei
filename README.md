# Wuwei website

A static site for GitHub Pages. Plain HTML, CSS and JavaScript, no build step.
Animation uses GSAP from a CDN. Scrolling is the normal browser scroll. React Bits is not used because it needs React.

## Put it online

1. Create a public repository and upload everything in this folder to the main branch.
2. In the repository, open Settings, then Pages. Choose Deploy from a branch, main, root folder.
3. Tick Enforce HTTPS once the option appears. The pages also redirect http to https by script.
4. Optional: add a custom domain in the same Pages settings and in your domain provider.

## Replace these placeholders

| What | Where |
| --- | --- |
| `https://YOUR-DOMAIN.example` | Every page head (canonical, hreflang, og:url), `sitemap.xml`, `robots.txt`, `assets/js/config.js`. Use find and replace across the whole folder |
| `[bracketed text]` | Privacy and terms pages in all three languages |
| `SITE_BASE` in `404.html` | Keep `/` for a custom domain or `username.github.io`. For `username.github.io/repo-name/` set it to `/repo-name/` |
| Trial code | `unlockHash` in `assets/js/config.js` is the SHA-256 of `FAMILY` |

## Folder map

```
index.html            picks a language from the browser setting
404.html              custom not-found page
en/ zh-hant/ zh-hans/ one folder per language, same five pages in each
  index.html          home
  quiz/               the assessment
  contact/            form
  privacy/ terms/     setup pages
content/              all quiz text and recommendations, one JSON file per language
  scoring.json        which questions feed which pattern
assets/css/main.css   all styles and color tokens
assets/js/            config, site (consent, motion), quiz, form
admin/                site manager (needs the backend)
backend/              Cloudflare Worker, database files and SETUP.md
```

## Building the other two languages

1. Pages: each file in `zh-hant/` and `zh-hans/` is a copy of the English page with a TODO comment at the top. Translate the visible text, the `<title>`, the meta description, the `og:` text and the `data-` message attributes (form messages, quiz error, disclaimer).
2. Quiz and results text: fill in `content/zh-hant.json` and `content/zh-hans.json`. Every value starts empty, and an empty value shows the English text, so you can translate a little at a time. Use the editor at `/admin/` to see each field with its name.
3. 404 page: translate the two hidden sections in `404.html`.
4. Keep `lang`, `hreflang` and the URLs as they are.

## Features and where they live

- Secrets: nothing secret is in the front end. `assets/js/config.js` holds public values only. A form access key from Web3Forms is public by design. Private keys, real unlock codes and payment secrets belong on a server (see below)
- Trial unlock: the code is stored as a hash, but anyone can still guess or test it in their browser, so it only suits family and friends. For real sales, point `unlockEndpoint` at a server function that holds the codes and answers `{"ok": true}` or `{"ok": false}`. A Cloudflare Worker or Supabase Edge Function works
- Cookie banner: choice is saved as `wuwei.consent`. Analytics and statistics load only after Accept. Set `analyticsSrc` or `statsEndpoint` in `config.js` to use them. Footer button reopens the banner
- Contact form: set `formEndpoint` (and `formAccessKey` for Web3Forms) in `config.js`. Validation is in `assets/js/form.js`. Spam protection is a hidden field plus a three-second minimum fill time. Add the service's own captcha later if spam gets through
- Statistics: setup only. The quiz sends a `quiz_complete` event with the pattern id when consent is given and `statsEndpoint` is set. You still need to create the receiving endpoint, for example in Supabase
- Dark mode: not built. All colors are tokens at the top of `assets/css/main.css`. Add a `[data-theme="dark"]` block with new values (a commented outline is there) and a toggle script
- Media slots: set `media` in `content/*.json` (blend, diet, yoga) to a video file path or embed address and it appears in the results
- Sitemap and robots: edit the domain, then submit `sitemap.xml` in Google Search Console. `/admin/` is excluded from robots.txt and marked noindex

## Editing content

Once the backend in `backend/SETUP.md` is set up, use `/admin/` to change questions, advice, words, price and access codes. Until `apiBase` is set in `config.js`, the site runs from the files in `content/` and the old trial code.

## Preview on your computer

Opening the files directly will not load the quiz. Run a small server in this folder and open http://localhost:8000

```
python3 -m http.server 8000
```

## Review before launch

- The recommendation text (oils, drops, diet, yoga) is starter content so the site works end to end. Have your practitioner review and replace it
- The privacy and terms pages are outlines, not legal advice
- GSAP loads from a public CDN. To avoid third-party requests, download the files into `assets/vendor/` and change the script addresses
