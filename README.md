# Website Tech Stack & SEO Meta API

A small, fast HTTP API (Cloudflare Worker, single file, no dependencies) that fetches one public web page and returns:

- `GET /techstack?url=example.com` - detected technologies (CMS, ecommerce, JS frameworks, analytics, ads pixels, CDN/hosting, web server, payments, live chat, cookie consent...; 160+ signatures) with category, version when visible, confidence and evidence.
- `GET /meta?url=example.com` - SEO metadata: title, meta description, canonical, lang, robots, Open Graph, Twitter card, icons, hreflang, H1/H2, schema.org types, image alt stats, link counts, word count, plus a 0-100 SEO score with a list of issues.
- `GET /analyze?url=example.com` - both in one call.

Plain HTTP only (no headless browser), so it is fast (typically under 2 s) and cheap. Private/local addresses are refused. One page per request; 15 s timeout; first 3 MB of HTML.

Available on RapidAPI (search "Website Tech Stack & SEO Meta").

Built with AI assistance (Claude) and reviewed/tested by Pajaron OU. License: Apache-2.0.
