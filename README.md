# Website Tech Stack & SEO Meta API

[![RapidAPI](https://img.shields.io/badge/RapidAPI-Website%20Tech%20Stack%20%26%20SEO%20Meta-0055DA?logo=rapid&logoColor=white)](https://rapidapi.com/agebreak/api/website-tech-stack-seo-meta) [![Free plan](https://img.shields.io/badge/free%20plan-100%20req%2Fmonth-2ea44f)](https://rapidapi.com/agebreak/api/website-tech-stack-seo-meta/pricing)

A small, fast HTTP API (Cloudflare Worker, single file, no dependencies) that fetches one public web page and returns:

- `GET /techstack?url=example.com` - detected technologies (CMS, ecommerce, JS frameworks, analytics, ads pixels, CDN/hosting, web server, payments, live chat, cookie consent...; 160+ signatures) with category, version when visible, confidence and evidence.
- `GET /meta?url=example.com` - SEO metadata: title, meta description, canonical, lang, robots, Open Graph, Twitter card, icons, hreflang, H1/H2, schema.org types, image alt stats, link counts, word count, plus a 0-100 SEO score with a list of issues.
- `GET /analyze?url=example.com` - both in one call.

Plain HTTP only (no headless browser), so it is fast (typically under 2 s) and cheap. Private/local addresses are refused. One page per request; 15 s timeout; first 3 MB of HTML.

## Use it on RapidAPI

**[Website Tech Stack & SEO Meta on RapidAPI](https://rapidapi.com/agebreak/api/website-tech-stack-seo-meta)** - hosted, nothing to deploy. Free BASIC plan (100 requests/month) to try it, paid plan for volume.

```bash
curl -s "https://website-tech-stack-seo-meta.p.rapidapi.com/analyze?url=nextjs.org" \
  -H "x-rapidapi-key: $RAPIDAPI_KEY" \
  -H "x-rapidapi-host: website-tech-stack-seo-meta.p.rapidapi.com"
```

Tutorial: [Detect a website's tech stack and SEO meta tags with one API call (Node CSV report)](https://dev.to/agebreakcoprog/detect-a-websites-tech-stack-and-seo-meta-tags-with-one-api-call-node-csv-report-2ld4)

Built with AI assistance (Claude) and reviewed/tested by Pajaron OU. License: Apache-2.0.
