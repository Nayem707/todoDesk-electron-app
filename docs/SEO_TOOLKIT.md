# SEO Toolkit

Site-level SEO tools live under **Web Analyze → SEO Toolkit**. Single-page SEO scoring stays in **Web Audit**.

## Features

| Tool | What it does |
|------|----------------|
| Sitemap | Finds sitemaps via `robots.txt` and common paths, parses indexes, validates XML/protocol fields, flags duplicates, checks HTTP status (capped). |
| Crawler | Same-host crawl with depth, URL cap, concurrency, timeout, cancel. Titles, descriptions, H1, canonical, noindex, hreflang, robots. |
| Reports | Critical / warning / passed issues. History in SQLite. Export JSON, CSV, PDF. |
| Search Console | Official Google APIs after OAuth. |

Network I/O runs in the Electron main process. Localhost and private IPs are blocked (SSRF).

## Google Search Console setup

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project and enable **Google Search Console API**.
3. Configure the OAuth consent screen.
4. Create an OAuth client of type **Desktop app**.
5. In TodoDesk: Web Analyze → SEO Toolkit → Search Console. Paste client ID and secret, save, then Connect Google.

Authorized redirect URIs are loopback (`http://127.0.0.1:<port>`). Tokens and the client secret are stored in the main process (`userData/seo-toolkit/`), never returned to the renderer after save.

Required Google APIs / scopes:

- `https://www.googleapis.com/auth/webmasters`
- Sites, sitemaps, Search Analytics: Webmasters v3
- URL Inspection: `searchconsole.googleapis.com`

Quota, 401, and 403 errors are shown as friendly messages. You must own or have access to the Search Console property.

## Limits

- Sitemap status checks: first 200 URLs.
- Nested sitemaps: 25 files / 4000 URLs.
- Crawl defaults: depth 2, 60 URLs, concurrency 3 (UI can raise within caps).
- PDF export is a compact text dump, not a designed report.
- Crawl uses HTTP HTML, not a full browser render (JS-only sites may look empty).
