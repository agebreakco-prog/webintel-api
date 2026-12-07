// Website Tech Stack & SEO Meta API - Cloudflare Worker (single file, no deps).
// Endpoints: GET /techstack?url=  GET /meta?url=  GET /health
// AI-assisted code (Claude), reviewed and tested by Pajaron OU. Apache-2.0.

const UA = 'Mozilla/5.0 (compatible; WebIntelAPI/1.0; +https://rapidapi.com)';
const MAX_BYTES = 3 * 1024 * 1024;

const json = (obj, status = 200) => new Response(JSON.stringify(obj, null, 2), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
});

function normalizeUrl(input) {
  let s = String(input || '').trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s); u.hash = '';
    const h = u.hostname;
    if (h === 'localhost' || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith('.local') || h.endsWith('.internal')) return null;
    return u.href;
  } catch { return null; }
}

async function fetchPage(url) {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'en-US,en;q=0.8' } });
    const reader = res.body ? res.body.getReader() : null;
    const chunks = []; let total = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_BYTES) { await reader.cancel(); break; }
        chunks.push(value);
      }
    }
    const buf = new Uint8Array(Math.min(total, MAX_BYTES)); let off = 0;
    for (const c of chunks) { const n = Math.min(c.length, buf.length - off); buf.set(c.subarray(0, n), off); off += n; if (off >= buf.length) break; }
    const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    return { status: res.status, finalUrl: res.url || url, headers: res.headers, html, loadMs: Date.now() - t0, truncated: total > MAX_BYTES };
  } finally { clearTimeout(timer); }
}

// ---- tiny HTML helpers (regex based, good enough for head metadata)
const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const clean = (s) => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
function attrs(tag) {
  const out = {}; const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  const inner = tag.replace(/^<\s*[a-zA-Z0-9]+/, '').replace(/\/?>$/, '');
  let m; while ((m = re.exec(inner))) out[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5] ?? '');
  return out;
}
const tags = (html, name) => (html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || []).map(attrs);
const firstText = (html, name) => { const m = html.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i')); return m ? clean(m[1]) : ''; };
const allText = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'gi'))].map((m) => clean(m[1])).filter(Boolean);
const abs = (u, base) => { try { return new URL(u, base).href; } catch { return null; } };

// ---- tech stack
// Technology signatures. Each: name, category, and any of:
//  html: regex on raw HTML; script: regex on <script src>; meta: {name: regex} on meta generator etc.;
//  header: {headerName: regex}; cookie: regex on set-cookie names; link: regex on <link href>.
//  version: optional regex with one capture group applied to html/script/meta/header text.
const SIGNATURES = [
    // CMS
    { name: 'WordPress', category: 'CMS', html: /wp-content\/|wp-includes\//i, meta: { generator: /WordPress\s*([\d.]+)?/i }, link: /wp-json/ },
    { name: 'Drupal', category: 'CMS', html: /\/sites\/(default|all)\/(files|modules|themes)\//i, header: { 'x-generator': /Drupal/i, 'x-drupal-cache': /./ }, meta: { generator: /Drupal\s*([\d.]+)?/i } },
    { name: 'Joomla', category: 'CMS', meta: { generator: /Joomla/i }, html: /\/media\/jui\/|com_content/i },
    { name: 'Ghost', category: 'CMS', meta: { generator: /Ghost\s*([\d.]+)?/i } },
    { name: 'Wix', category: 'Website builder', html: /static\.wixstatic\.com|wix-bolt|_wixCssImports/i, header: { 'x-wix-request-id': /./ } },
    { name: 'Squarespace', category: 'Website builder', html: /static1?\.squarespace\.com|Squarespace\.Constants/i },
    { name: 'Webflow', category: 'Website builder', html: /data-wf-site|assets\.website-files\.com|webflow\.js/i, meta: { generator: /Webflow/i } },
    { name: 'Framer', category: 'Website builder', html: /framerusercontent\.com|__framer/i, meta: { generator: /Framer/i } },
    { name: 'Weebly', category: 'Website builder', html: /editmysite\.com|weebly/i },
    { name: 'HubSpot CMS', category: 'CMS', header: { 'x-hs-hub-id': /./ }, html: /hs-sites\.com|hubspot-cms/i },
    { name: 'Contentful', category: 'Headless CMS', html: /images\.ctfassets\.net|cdn\.contentful\.com/i },
    { name: 'Sanity', category: 'Headless CMS', html: /cdn\.sanity\.io/i },
    { name: 'Strapi', category: 'Headless CMS', header: { 'x-powered-by': /Strapi/i } },
    { name: 'Blogger', category: 'CMS', html: /blogger\.com\/static|\.blogspot\.com/i, meta: { generator: /Blogger/i } },
    { name: 'Medium', category: 'Blog platform', html: /cdn-client\.medium\.com/i },
    { name: 'Substack', category: 'Newsletter', html: /substackcdn\.com/i },
    { name: 'TYPO3', category: 'CMS', meta: { generator: /TYPO3/i }, html: /typo3temp|typo3conf/i },
    { name: 'Craft CMS', category: 'CMS', header: { 'x-powered-by': /Craft CMS/i }, cookie: /CraftSessionId/ },
    { name: 'Hugo', category: 'Static site generator', meta: { generator: /Hugo\s*([\d.]+)?/i } },
    { name: 'Jekyll', category: 'Static site generator', meta: { generator: /Jekyll/i } },
    { name: 'Docusaurus', category: 'Static site generator', meta: { generator: /Docusaurus\s*v?([\d.]+)?/i }, html: /docusaurus[-_]|__docusaurus/i },
    { name: 'Gatsby', category: 'Static site generator', html: /id="___gatsby"|gatsby-/i, meta: { generator: /Gatsby\s*([\d.]+)?/i } },
    { name: 'Astro', category: 'Static site generator', html: /astro-island|data-astro-cid/i, meta: { generator: /Astro\s*v?([\d.]+)?/i } },
    { name: 'GitBook', category: 'Documentation', html: /gitbook\.(com|io)|gitbook-/i },
    { name: 'Mintlify', category: 'Documentation', html: /mintlify\.(com|app)|mintcdn\.com/i },
    // Ecommerce
    { name: 'Shopify', category: 'Ecommerce', html: /cdn\.shopify\.com|Shopify\.theme|myshopify\.com/i, header: { 'x-shopid': /./, 'x-shopify-stage': /./ }, cookie: /_shopify_/ },
    { name: 'WooCommerce', category: 'Ecommerce', html: /plugins\/woocommerce\/|woocommerce-(page|cart|checkout)|wc-block-/i },
    { name: 'Magento', category: 'Ecommerce', html: /Mage\.Cookies|\/static\/version\d+\/frontend\/|mage\/cookies/i, cookie: /^(frontend|mage-cache)/ },
    { name: 'BigCommerce', category: 'Ecommerce', html: /cdn\d*\.bigcommerce\.com/i },
    { name: 'PrestaShop', category: 'Ecommerce', meta: { generator: /PrestaShop/i }, html: /prestashop\.(js|min)|var prestashop/i },
    { name: 'Salesforce Commerce Cloud', category: 'Ecommerce', html: /demandware\.(static|net)|dwanalytics/i },
    { name: 'Shopware', category: 'Ecommerce', html: /\/bundles\/storefront\/|sw-cookie|shopware\.(com|de)\/[^"']*\.js/i },
    { name: 'Ecwid', category: 'Ecommerce', html: /app\.ecwid\.com/i },
    { name: 'Gumroad', category: 'Ecommerce', script: /gumroad\.com\/js/i },
    { name: 'Lemon Squeezy', category: 'Ecommerce', script: /lemonsqueezy/i },
    { name: 'OpenCart', category: 'Ecommerce', html: /catalog\/view\/theme|route=common/i },
    // JS frameworks
    { name: 'React', category: 'JavaScript framework', html: /data-reactroot|react-dom|__REACT_DEVTOOLS|_reactListening/i, script: /react(\.production|-dom)/i },
    { name: 'Next.js', category: 'JavaScript framework', html: /__NEXT_DATA__|\/_next\/static/i, header: { 'x-powered-by': /Next\.js\s*([\d.]+)?/i } },
    { name: 'Vue.js', category: 'JavaScript framework', html: /data-v-[0-9a-f]{8}|__VUE__|vue(\.min|\.runtime)?\.js/i },
    { name: 'Nuxt', category: 'JavaScript framework', html: /__NUXT__|\/_nuxt\//i },
    { name: 'Angular', category: 'JavaScript framework', html: /ng-version="([\d.]+)"|ng-app|_nghost/i },
    { name: 'Svelte', category: 'JavaScript framework', html: /svelte-[a-z0-9]{5,}/i },
    { name: 'SvelteKit', category: 'JavaScript framework', html: /__sveltekit|\/_app\/immutable\//i },
    { name: 'Remix', category: 'JavaScript framework', html: /__remixContext|__remixManifest/i },
    { name: 'Ember.js', category: 'JavaScript framework', html: /ember-application|data-ember/i },
    { name: 'Alpine.js', category: 'JavaScript library', html: /\sx-data=|alpinejs/i },
    { name: 'htmx', category: 'JavaScript library', html: /hx-(get|post|target|swap)=|htmx\.org|htmx(\.min)?\.js/i },
    { name: 'jQuery', category: 'JavaScript library', script: /jquery[.-]?([\d.]+)?(\.min)?\.js/i, html: /jquery(\.min)?\.js/i },
    { name: 'Lodash', category: 'JavaScript library', script: /lodash/i },
    { name: 'GSAP', category: 'JavaScript library', script: /gsap|TweenMax/i },
    { name: 'Three.js', category: 'JavaScript library', script: /three(\.module)?(\.min)?\.js/i },
    { name: 'Stimulus', category: 'JavaScript framework', html: /data-controller=/i },
    { name: 'Turbo', category: 'JavaScript framework', html: /turbo-frame|data-turbo/i },
    // CSS / UI
    { name: 'Bootstrap', category: 'UI framework', html: /bootstrap(\.bundle)?(\.min)?\.(css|js)/i },
    { name: 'Tailwind CSS', category: 'UI framework', html: /tailwind(css)?[.\/-]|--tw-[a-z]/i },
    { name: 'Font Awesome', category: 'Font', html: /font-?awesome|fa-solid|kit\.fontawesome\.com/i },
    { name: 'Google Fonts', category: 'Font', html: /fonts\.googleapis\.com|fonts\.gstatic\.com/i },
    { name: 'Adobe Fonts', category: 'Font', html: /use\.typekit\.net/i },
    { name: 'Material UI', category: 'UI framework', html: /MuiButton|Mui[A-Z][a-z]+-root/ },
    { name: 'Chakra UI', category: 'UI framework', html: /chakra-ui|class="chakra-/i },
    // Analytics & marketing
    { name: 'Google Analytics', category: 'Analytics', html: /google-analytics\.com\/(analytics|ga)\.js|gtag\('config',\s*'(G|UA)-/i, script: /googletagmanager\.com\/gtag\/js/i },
    { name: 'Google Tag Manager', category: 'Tag manager', html: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/ },
    { name: 'Google Ads', category: 'Advertising', html: /googleadservices\.com|AW-\d{6,}/ },
    { name: 'Google AdSense', category: 'Advertising', html: /pagead2\.googlesyndication\.com|adsbygoogle/i },
    { name: 'Meta Pixel', category: 'Advertising', html: /connect\.facebook\.net\/[^"']*fbevents\.js|fbq\('init'/i },
    { name: 'LinkedIn Insight', category: 'Advertising', html: /snap\.licdn\.com|_linkedin_partner_id/i },
    { name: 'TikTok Pixel', category: 'Advertising', html: /analytics\.tiktok\.com/i },
    { name: 'X (Twitter) Pixel', category: 'Advertising', html: /static\.ads-twitter\.com|twq\('init'/i },
    { name: 'Pinterest Tag', category: 'Advertising', html: /s\.pinimg\.com\/ct\/core\.js|pintrk\(/i },
    { name: 'Microsoft Clarity', category: 'Analytics', html: /clarity\.ms\/tag/i },
    { name: 'Hotjar', category: 'Analytics', html: /static\.hotjar\.com|hjSiteSettings/i },
    { name: 'Plausible', category: 'Analytics', script: /plausible\.io\/js/i },
    { name: 'Fathom', category: 'Analytics', script: /cdn\.usefathom\.com/i },
    { name: 'Matomo', category: 'Analytics', html: /matomo\.js|piwik\.js|_paq\.push/i },
    { name: 'Mixpanel', category: 'Analytics', html: /cdn\.mxpnl\.com|mixpanel\.init/i },
    { name: 'Amplitude', category: 'Analytics', html: /cdn\.amplitude\.com|amplitude\.getInstance/i },
    { name: 'Segment', category: 'Analytics', html: /cdn\.segment\.com\/analytics\.js/i },
    { name: 'Heap', category: 'Analytics', html: /cdn\.heapanalytics\.com|heap\.load/i },
    { name: 'PostHog', category: 'Analytics', html: /[a-z]+\.i\.posthog\.com|posthog\.init\(|posthog(-js)?(\.min)?\.js|array\.full\.js/i },
    { name: 'Vercel Analytics', category: 'Analytics', html: /\/_vercel\/insights|va\.vercel-scripts\.com/i },
    { name: 'Cloudflare Web Analytics', category: 'Analytics', html: /static\.cloudflareinsights\.com/i },
    { name: 'Yandex Metrica', category: 'Analytics', html: /mc\.yandex\.ru\/metrika/i },
    { name: 'HubSpot', category: 'Marketing automation', html: /js\.hs-scripts\.com|js\.hsforms\.net|hs-analytics/i },
    { name: 'Marketo', category: 'Marketing automation', html: /munchkin\.marketo\.net|mktoForms/i },
    { name: 'Mailchimp', category: 'Email marketing', html: /chimpstatic\.com|list-manage\.com/i },
    { name: 'Klaviyo', category: 'Email marketing', html: /static\.klaviyo\.com|klaviyo\.js/i },
    { name: 'ConvertKit (Kit)', category: 'Email marketing', html: /convertkit\.com|ck\.page/i },
    { name: 'Optimizely', category: 'A/B testing', html: /cdn\.optimizely\.com/i },
    { name: 'VWO', category: 'A/B testing', html: /dev\.visualwebsiteoptimizer\.com/i },
    // Consent
    { name: 'OneTrust', category: 'Cookie consent', html: /cdn\.cookielaw\.org|optanon/i },
    { name: 'Cookiebot', category: 'Cookie consent', html: /consent\.cookiebot\.com/i },
    { name: 'CookieYes', category: 'Cookie consent', html: /cdn-cookieyes\.com/i },
    { name: 'Usercentrics', category: 'Cookie consent', html: /usercentrics\.eu/i },
    // Chat / support
    { name: 'Intercom', category: 'Live chat', html: /widget\.intercom\.io|intercomSettings/i },
    { name: 'Drift', category: 'Live chat', html: /js\.driftt\.com/i },
    { name: 'Zendesk', category: 'Customer support', html: /static\.zdassets\.com|zEmbed/i },
    { name: 'Crisp', category: 'Live chat', html: /client\.crisp\.chat/i },
    { name: 'Tawk.to', category: 'Live chat', html: /embed\.tawk\.to/i },
    { name: 'LiveChat', category: 'Live chat', html: /cdn\.livechatinc\.com/i },
    { name: 'Tidio', category: 'Live chat', html: /code\.tidio\.co/i },
    { name: 'Freshchat', category: 'Live chat', html: /wchat\.freshchat\.com|widget\.freshworks\.com/i },
    // Payments
    { name: 'Stripe', category: 'Payments', html: /js\.stripe\.com/i },
    { name: 'PayPal', category: 'Payments', html: /paypal\.com\/sdk\/js|paypalobjects\.com/i },
    { name: 'Paddle', category: 'Payments', html: /cdn\.paddle\.com/i },
    { name: 'Klarna', category: 'Payments', html: /klarna(cdn|services|evt)?\.(com|net)|klarna-(placement|payments)/i },
    { name: 'Afterpay', category: 'Payments', html: /afterpay\.com|clearpay\.co\.uk/i },
    // CDN / hosting / servers
    { name: 'Cloudflare', category: 'CDN', header: { server: /cloudflare/i, 'cf-ray': /./ } },
    { name: 'Fastly', category: 'CDN', header: { 'x-served-by': /cache-/i, 'fastly-debug-digest': /./ } },
    { name: 'Amazon CloudFront', category: 'CDN', header: { via: /CloudFront/i, 'x-amz-cf-id': /./ } },
    { name: 'Akamai', category: 'CDN', header: { 'x-akamai-transformed': /./, server: /AkamaiGHost/i } },
    { name: 'Vercel', category: 'Hosting', header: { server: /Vercel/i, 'x-vercel-id': /./ } },
    { name: 'Netlify', category: 'Hosting', header: { server: /Netlify/i, 'x-nf-request-id': /./ } },
    { name: 'GitHub Pages', category: 'Hosting', header: { server: /GitHub\.com/i } },
    { name: 'Heroku', category: 'Hosting', header: { via: /vegur/i } },
    { name: 'Fly.io', category: 'Hosting', header: { server: /Fly\//i, 'fly-request-id': /./ } },
    { name: 'Render', category: 'Hosting', header: { 'x-render-origin-server': /./ } },
    { name: 'WP Engine', category: 'Hosting', header: { 'x-powered-by': /WP Engine/i, 'wpe-backend': /./ } },
    { name: 'Kinsta', category: 'Hosting', header: { 'x-kinsta-cache': /./ } },
    { name: 'Amazon S3', category: 'Hosting', header: { server: /AmazonS3/i } },
    { name: 'Google Cloud', category: 'Hosting', header: { server: /Google Frontend|gws/i, via: /1\.1 google/i } },
    { name: 'Microsoft Azure', category: 'Hosting', header: { 'x-azure-ref': /./, 'x-ms-request-id': /./ } },
    { name: 'Nginx', category: 'Web server', header: { server: /nginx\/?([\d.]+)?/i } },
    { name: 'Apache', category: 'Web server', header: { server: /Apache\/?([\d.]+)?/i } },
    { name: 'Microsoft IIS', category: 'Web server', header: { server: /Microsoft-IIS\/?([\d.]+)?/i } },
    { name: 'LiteSpeed', category: 'Web server', header: { server: /LiteSpeed/i } },
    { name: 'Caddy', category: 'Web server', header: { server: /Caddy/i } },
    { name: 'Varnish', category: 'Cache', header: { via: /varnish/i, 'x-varnish': /./ } },
    // Backend
    { name: 'PHP', category: 'Programming language', header: { 'x-powered-by': /PHP\/?([\d.]+)?/i }, cookie: /PHPSESSID/ },
    { name: 'ASP.NET', category: 'Web framework', header: { 'x-powered-by': /ASP\.NET/i, 'x-aspnet-version': /([\d.]+)/ }, cookie: /ASP\.NET_SessionId|\.AspNetCore\./ },
    { name: 'Express', category: 'Web framework', header: { 'x-powered-by': /Express/i } },
    { name: 'Ruby on Rails', category: 'Web framework', html: /csrf-param" content="authenticity_token/i, cookie: /_rails_session|_session_id/ },
    { name: 'Django', category: 'Web framework', cookie: /csrftoken|django_language/, html: /csrfmiddlewaretoken/i },
    { name: 'Laravel', category: 'Web framework', cookie: /laravel_session|XSRF-TOKEN/ },
    { name: 'Java', category: 'Programming language', cookie: /JSESSIONID/ },
    // Misc
    { name: 'reCAPTCHA', category: 'Security', html: /google\.com\/recaptcha|grecaptcha/i },
    { name: 'hCaptcha', category: 'Security', html: /hcaptcha\.com/i },
    { name: 'Cloudflare Turnstile', category: 'Security', html: /challenges\.cloudflare\.com\/turnstile/i },
    { name: 'YouTube embed', category: 'Video', html: /youtube\.com\/embed|youtube-nocookie\.com/i },
    { name: 'Vimeo', category: 'Video', html: /player\.vimeo\.com/i },
    { name: 'Wistia', category: 'Video', html: /fast\.wistia\.(com|net)/i },
    { name: 'Algolia', category: 'Search', html: /algolia(net)?\.(com|net)|algoliasearch/i },
    { name: 'Sentry', category: 'Error monitoring', html: /browser\.sentry-cdn\.com|sentry\.io|Sentry\.init/i },
    { name: 'Datadog RUM', category: 'Monitoring', html: /datadoghq-browser-agent|DD_RUM/i },
    { name: 'New Relic', category: 'Monitoring', html: /js-agent\.newrelic\.com|NREUM/i },
    { name: 'Typeform', category: 'Forms', html: /embed\.typeform\.com/i },
    { name: 'Calendly', category: 'Scheduling', html: /assets\.calendly\.com/i },
    { name: 'Trustpilot', category: 'Reviews', html: /widget\.trustpilot\.com/i },
    { name: 'Disqus', category: 'Comments', html: /disqus\.com\/embed/i },
    { name: 'Google Maps', category: 'Maps', html: /maps\.googleapis\.com|google\.com\/maps\/embed/i },
    { name: 'Mapbox', category: 'Maps', html: /api\.mapbox\.com/i },
    { name: 'jsDelivr', category: 'CDN', html: /cdn\.jsdelivr\.net/i },
    { name: 'unpkg', category: 'CDN', html: /unpkg\.com/i },
    { name: 'cdnjs', category: 'CDN', html: /cdnjs\.cloudflare\.com/i },
    { name: 'Elementor', category: 'Page builder', html: /plugins\/elementor\/|elementor-(widget|section|kit)-/i },
    { name: 'Divi', category: 'Page builder', html: /et_pb_section|\/themes\/Divi\// },
    { name: 'Yoast SEO', category: 'SEO', html: /yoast-schema-graph|Yoast SEO/i },
    { name: 'Rank Math', category: 'SEO', html: /rank-math|rankmath/i },
    { name: 'Open Graph', category: 'SEO', html: /property="og:/i },
    { name: 'Schema.org JSON-LD', category: 'SEO', html: /application\/ld\+json/i },
    { name: 'PWA (Web App Manifest)', category: 'Miscellaneous', html: /rel="manifest"/i },
    { name: 'HSTS', category: 'Security', header: { 'strict-transport-security': /./ } },
    { name: 'HTTP/3', category: 'Miscellaneous', header: { 'alt-svc': /h3/i } },
];


function detectTech(page) {
  const { html, headers } = page;
  const scripts = tags(html, 'script').map((a) => a.src).filter(Boolean);
  const links = tags(html, 'link').map((a) => a.href).filter(Boolean);
  const metas = {};
  for (const a of tags(html, 'meta')) { const k = (a.name || a.property || '').toLowerCase(); if (k && !(k in metas)) metas[k] = a.content || ''; }
  const cookies = (headers.getSetCookie ? headers.getSetCookie() : (headers.get('set-cookie') ? [headers.get('set-cookie')] : [])).map((c) => c.split('=')[0].trim());
  const found = new Map();
  const hit = (sig, kind, evidence, m) => {
    const p = found.get(sig.name) || { name: sig.name, category: sig.category, version: null, evidence: [], score: 0 };
    p.score += kind === 'header' || kind === 'meta' || kind === 'cookie' ? 2 : 1;
    if (p.evidence.length < 3) p.evidence.push(`${kind}: ${String(evidence).slice(0, 120)}`);
    if (!p.version && m && m[1] && /^\d+(\.\d+)*$/.test(m[1])) p.version = m[1];
    found.set(sig.name, p);
  };
  for (const sig of SIGNATURES) {
    if (sig.html) { const m = html.match(sig.html); if (m) hit(sig, 'html', m[0], m); }
    if (sig.script) for (const s of scripts) { const m = s.match(sig.script); if (m) { hit(sig, 'script', s, m); break; } }
    if (sig.link) for (const l of links) { const m = l.match(sig.link); if (m) { hit(sig, 'link', l, m); break; } }
    if (sig.meta) for (const [k, re] of Object.entries(sig.meta)) { const v = metas[k]; const m = v && v.match(re); if (m) hit(sig, 'meta', `${k}=${v}`, m); }
    if (sig.header) for (const [k, re] of Object.entries(sig.header)) { const v = headers.get(k); const m = v && v.match(re); if (m) hit(sig, 'header', `${k}: ${v}`, m); }
    if (sig.cookie) for (const c of cookies) { if (sig.cookie.test(c)) { hit(sig, 'cookie', c); break; } }
  }
  const technologies = [...found.values()].map((t) => ({ name: t.name, category: t.category, version: t.version, confidence: t.score >= 2 ? 'high' : 'medium', evidence: t.evidence }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const byCategory = {};
  for (const t of technologies) (byCategory[t.category] ||= []).push(t.name);
  return { technologyCount: technologies.length, byCategory, technologies, server: headers.get('server'), poweredBy: headers.get('x-powered-by'), generator: metas.generator || null };
}

// ---- SEO meta + audit
function seoMeta(page) {
  const { html, finalUrl, headers, status } = page;
  const head = (html.match(/<head\b[\s\S]*?<\/head>/i) || [html])[0];
  const metas = tags(head, 'meta'); const links = tags(head, 'link');
  const metaBy = (key, val) => (metas.find((a) => (a[key] || '').toLowerCase() === val) || {}).content || null;
  const title = firstText(head, 'title') || null;
  const description = metaBy('name', 'description');
  const og = {}; const twitter = {};
  for (const a of metas) {
    const p = (a.property || a.name || '').toLowerCase();
    if (p.startsWith('og:')) og[p.slice(3)] ??= a.content || '';
    if (p.startsWith('twitter:')) twitter[p.slice(8)] ??= a.content || '';
  }
  const linkBy = (rel) => links.filter((a) => (a.rel || '').toLowerCase().split(/\s+/).includes(rel));
  const canonical = linkBy('canonical')[0]?.href ? abs(linkBy('canonical')[0].href, finalUrl) : null;
  const icons = links.filter((a) => /(^|\s)(icon|apple-touch-icon|shortcut)(\s|$)/i.test(a.rel || '')).map((a) => ({ rel: a.rel, url: abs(a.href, finalUrl), sizes: a.sizes || null })).filter((i) => i.url);
  const hreflang = links.filter((a) => (a.rel || '').toLowerCase() === 'alternate' && a.hreflang).map((a) => ({ lang: a.hreflang, href: abs(a.href, finalUrl) }));
  const htmlTag = (html.match(/<html\b[^>]*>/i) || [''])[0];
  const lang = attrs(htmlTag).lang || null;
  const robots = metaBy('name', 'robots');
  const h1 = allText(html, 'h1').slice(0, 10); const h2 = allText(html, 'h2').slice(0, 20);
  const schemaTypes = [];
  for (const m of html.matchAll(/<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o['@type']) [].concat(o['@type']).forEach((t) => schemaTypes.push(String(t))); if (o['@graph']) walk(o['@graph']); }; walk(JSON.parse(m[1])); } catch { /* skip */ }
  }
  const imgs = tags(html, 'img'); const imgsNoAlt = imgs.filter((a) => !('alt' in a)).length;
  const host = new URL(finalUrl).hostname.replace(/^www\./, '');
  let internal = 0, external = 0;
  for (const a of tags(html, 'a')) { const u = a.href && abs(a.href, finalUrl); if (!u || !/^https?:/.test(u)) continue; if (new URL(u).hostname.replace(/^www\./, '') === host) internal++; else external++; }
  const body = (html.match(/<body\b[\s\S]*<\/body>/i) || [html])[0].replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const wordCount = (clean(body).match(/\S+/g) || []).length;

  const issues = []; const add = (severity, code, message) => issues.push({ severity, code, message });
  if (status >= 400) add('error', 'http-error', `Page returns HTTP ${status}`);
  if (!title) add('error', 'missing-title', 'Missing <title>');
  else if (title.length < 30 || title.length > 60) add('warning', 'title-length', `Title is ${title.length} chars (recommended 30-60)`);
  if (!description) add('error', 'missing-meta-description', 'Missing meta description');
  else if (description.length < 70 || description.length > 160) add('warning', 'meta-description-length', `Meta description is ${description.length} chars (recommended 70-160)`);
  if (!h1.length) add('error', 'missing-h1', 'No <h1> heading'); else if (h1.length > 1) add('notice', 'multiple-h1', `${h1.length} <h1> headings`);
  if (!canonical) add('warning', 'missing-canonical', 'No canonical link');
  if (/noindex/i.test(robots || '') || /noindex/i.test(headers.get('x-robots-tag') || '')) add('warning', 'noindex', 'Page is set to noindex');
  if (!lang) add('notice', 'missing-lang', 'No lang attribute on <html>');
  if (!metaBy('name', 'viewport')) add('warning', 'missing-viewport', 'No viewport meta tag');
  if (!og.title || !og.image) add('notice', 'incomplete-open-graph', 'Open Graph title or image missing');
  if (imgsNoAlt) add('warning', 'images-missing-alt', `${imgsNoAlt} of ${imgs.length} images have no alt attribute`);
  if (wordCount < 250) add('warning', 'thin-content', `Only ${wordCount} words of visible text`);
  if (!finalUrl.startsWith('https://')) add('warning', 'not-https', 'Page is not served over HTTPS');
  if (!schemaTypes.length) add('notice', 'no-structured-data', 'No schema.org JSON-LD found');
  const score = Math.max(0, 100 - issues.reduce((a, i) => a + (i.severity === 'error' ? 15 : i.severity === 'warning' ? 7 : 2), 0));
  return { title, description, canonical, lang, robots, openGraph: og, twitter, icons, hreflang, headings: { h1, h2 }, schemaTypes: [...new Set(schemaTypes)], images: { total: imgs.length, missingAlt: imgsNoAlt }, links: { internal, external }, wordCount, seoScore: score, issues };
}

export default {
  async fetch(request, env = {}) {
    const PROXY_SECRET = env.RAPIDAPI_PROXY_SECRET || '';
    const u = new URL(request.url);
    const path = u.pathname.replace(/\/+$/, '') || '/';
    if (path === '/health' || path === '/') return json({ ok: true, service: 'Website Tech Stack & SEO Meta API', endpoints: ['/techstack?url=', '/meta?url=', '/analyze?url='] });
    if (PROXY_SECRET && request.headers.get('x-rapidapi-proxy-secret') !== PROXY_SECRET) return json({ error: 'Forbidden: use the API through RapidAPI' }, 403);
    if (!['/techstack', '/meta', '/analyze'].includes(path)) return json({ error: 'Not found', endpoints: ['/techstack?url=', '/meta?url=', '/analyze?url='] }, 404);
    if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
    const url = normalizeUrl(u.searchParams.get('url'));
    if (!url) return json({ error: 'Query parameter "url" is missing or not a public http(s) URL. Example: ?url=example.com' }, 400);
    let page;
    try { page = await fetchPage(url); } catch (e) { return json({ url, error: e.name === 'AbortError' ? 'Timeout after 15 s' : `Fetch failed: ${e.message}` }, 502); }
    const base = { url, finalUrl: page.finalUrl, domain: new URL(page.finalUrl).hostname, statusCode: page.status, responseMs: page.loadMs, htmlTruncated: page.truncated };
    if (path === '/techstack') return json({ ...base, ...detectTech(page) });
    if (path === '/meta') return json({ ...base, ...seoMeta(page) });
    return json({ ...base, seo: seoMeta(page), tech: detectTech(page) });
  },
};
