// ============================================================
//  בניית אתר התדמית: site/ (העמודים המוכנים) + content/blog (המאמרים) -> dist/
//  העמודים ב-site/ מגיעים מתיקיית העיצוב, דרך כלים/בנייה/live.py. לא עורכים אותם כאן.
//  מאמר חדש = קובץ .md/.mdx ב-content/blog. הוא מקבל עמוד, כרטיס בדף הבית וב-/blog, ושורה ב-sitemap.
//  תוכן המאמר מטופל כנתונים בלבד (react-markdown בורח מ-HTML), ולכן מאמר לא יכול להריץ קוד.
// ============================================================
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, cpSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { transformSync } from 'esbuild'
import { parseFrontmatter } from '../src/lib/frontmatter.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SITE = join(ROOT, 'site'), DIST = join(ROOT, 'dist'), BLOG = join(ROOT, 'content', 'blog')
// תמונת הכותב בשורה שמתחת לכותרת. מי שאין לו תמונה מקבל עיגול עם האות הראשונה
const PHOTO = { 'אושרית בן שושן': '/assets/img/team/oshrit.webp', 'רון בן שושן': '/images/authors/ron.webp' }
const URL_ = 'https://www.alegriacatering.co.il', NAME = 'קייטרינג אלגריה', DEFAULT_COVER = '/assets/img/real/salads-table.webp'
const read = (f) => readFileSync(join(SITE, f), 'utf8')
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// בפונט של האתר למקף העברי אין רוחב, ולכן הוא מוחלף במקף רגיל
const heb = (s) => String(s || '').replace(/\u05be/g, '-')
// מירכאות ישרות בטקסט בעברית: בעברית כותבים גרשיים. מחליפים בגרשיים עבריים (״), בראשי תיבות ובמירכאות סביב מילים בעברית (22.12)
const HQ = /(?<=[\u0590-\u05ff])"(?=[\u0590-\u05ff])|(?<=^|[\s(])"(?=[\u0590-\u05ff])|(?<=[\u0590-\u05ff.,:;!?])"(?=$|[\s.,:;!?)])/g
const gq = (s) => String(s || '').replace(HQ, '\u05f4')
// אותו דבר בתוך HTML: רק בטקסט שבין התגיות, לא בערכים של מאפיינים
const gqHtml = (html) => html.replace(/>([^<]+)</g, (m, s) => '>' + gq(s.replace(/&quot;/g, '"')).replace(/"/g, '&quot;') + '<')
// מספר טלפון בתוך טקסט בעברית: בלי בידוד הוא מתהפך ונשבר בסוף שורה ("ל-054-543-7526" יוצא "054-543-7526-ל"). רק בטקסט, לא בתוך תגיות
const PHONE = /(^|[^\d])(0\d{1,2}-\d{3}-\d{4})(?!\d)/g
const tels = (html) => html.replace(/>([^<]+)</g, (m, s) => '>' + s.replace(PHONE, (x, pre, n) => `${pre}<bdi dir="ltr" style="white-space:nowrap">${n}</bdi>`) + '<')
const put = (f, s) => { const p = join(DIST, f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }
// החלפה בלי משמעות מיוחדת לסימן $
const fill = (t, o) => Object.entries(o).reduce((s, [k, v]) => { if (!s.includes(`{{${k}}}`)) throw new Error(`חסר {{${k}}} בתבנית`); return s.split(`{{${k}}}`).join(v) }, t)

// הסקריפטים והעיצוב בעמוד מכווצים, בלי ההערות הפנימיות
const shrink = (html) => html
  .replace(/<script>([\s\S]*?)<\/script>/g, (_, js) => `<script>${transformSync(js, { loader: 'js', minify: true, charset: 'utf8', target: 'es2021' }).code.trim().replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => `<style>${css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n').replace(/\n+/g, '\n').trim()}</style>`)

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })
cpSync(join(SITE, 'assets'), join(DIST, 'assets'), { recursive: true })
if (existsSync(join(ROOT, 'public', 'images'))) cpSync(join(ROOT, 'public', 'images'), join(DIST, 'images'), { recursive: true }) // כתובות של תמונות שכבר בשימוש
for (const f of readdirSync(SITE)) if (/\.(ico|png|webmanifest)$/.test(f)) cpSync(join(SITE, f), join(DIST, f))
for (const f of readdirSync(join(ROOT, 'public'))) if (/^[a-f0-9]{32}\.txt$/.test(f)) cpSync(join(ROOT, 'public', f), join(DIST, f)) // מפתח IndexNow, חייב לשבת בשורש האתר (scripts/indexnow.mjs)

// ---------- המאמרים ----------
const posts = readdirSync(BLOG).filter((f) => /\.mdx?$/.test(f)).map((f) => {
  const { data, body } = parseFrontmatter(readFileSync(join(BLOG, f), 'utf8'))
  return { ...data, body, slug: data.slug || f.replace(/\.mdx?$/, '') }
}).filter((p) => !p.draft && p.title && /^[a-z0-9-]+$/.test(p.slug)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(a.priority ?? 50) - Number(b.priority ?? 50) || a.slug.localeCompare(b.slug)) // באותו תאריך: priority בכותרת (נמוך קודם), ואז לפי הכתובת

// תמונות מאמר משרת אחר יורדות לאתר בזמן הבנייה: הדפדפן של הגולש לא פונה לשרת חיצוני (כך כתוב במדיניות הפרטיות)
const images = new Map()
async function local(src) {
  if (!src || !/^https?:/.test(src)) return src && existsSync(join(DIST, src)) ? src : null
  if (images.has(src)) return images.get(src)
  const id = src.split('/').pop().replace(/\W/g, '')
  let out = null
  if (existsSync(join(DIST, 'assets/blog', `${id}.webp`))) out = `/assets/blog/${id}.webp`
  else try {
    const r = await fetch(src, { signal: AbortSignal.timeout(20000) })
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif' }[(r.headers.get('content-type') || '').split(';')[0]]
    if (r.ok && ext) { put(`assets/blog/${id}.${ext}`, Buffer.from(await r.arrayBuffer())); out = `/assets/blog/${id}.${ext}` }
  } catch {}
  if (!out) console.warn('תמונה לא ירדה, והיא לא תופיע:', src)
  images.set(src, out)
  return out
}

// גרסאות קטנות לתמונות (pics.py ב-live.py מייצר). תמונה של מאמר חדש שעוד אין לה גרסאות מוצגת כרגיל
const PICS = existsSync(join(SITE, 'pics.json')) ? JSON.parse(read('pics.json')) : {}
const rs = (src, kind) => PICS[src]?.[kind] ? ` srcset="${PICS[src].srcset}" sizes="${PICS[src][kind]}"` : ''
// מפתח של Google Maps לביקורות החיות בדף הבית (reviews.js). מפתח של דפדפן: גלוי בעמוד מטבעו, ולכן מוגבל בגוגל לדומיין שלנו. בלי מפתח נשארות הביקורות שבעמוד
const MAPS_KEY = (process.env.GOOGLE_MAPS_KEY || '').trim()
if (MAPS_KEY && !/^[\w-]{20,120}$/.test(MAPS_KEY)) throw new Error('GOOGLE_MAPS_KEY לא נראה כמו מפתח')
const home = read('index.html').replace('data-key=""', () => `data-key="${MAPS_KEY}"`)
// הכרטיסים שבדף הבית נערכו ידנית. מאמר חדש מקבל כרטיס מהנתונים שלו
const curated = new Map([...home.matchAll(/<li><a href="\/blog\/([a-z0-9-]+)">[\s\S]*?<\/li>/g)].map((m) => [m[1], m[0]]))
const day = (d) => String(d || '').split('-').reverse().map(Number).join('.')
for (const p of posts) {
  const c = curated.get(p.slug)
  p.title = gq(heb(p.title)); p.desc = gq(heb(p.description || p.excerpt))
  // המשפט שנקטע ברשימה שבצד. למאמר בלי teaser חותכים את התיאור במילה שלמה
  p.teaser = p.teaser ? gq(heb(p.teaser)) : p.desc.slice(0, 66).replace(/[\s,.:]+\S*$/, '') + '…'
  p.cover = c ? c.match(/src="([^"]+)"/)[1] : (await local(p.cover)) || DEFAULT_COVER
  p.pos = c ? c.match(/style="([^"]+)"/)?.[1] || '' : ''
  p.card = c || `<li><a href="/blog/${p.slug}"><span class="ar-i"><img src="${esc(p.cover)}"${rs(p.cover, 'card')} alt="" loading="lazy"></span><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p><time>${day(p.date)}</time><i class="hi hi-arrow-left" aria-hidden="true"></i></a></li>`
}
const missing = [...curated.keys()].filter((s) => !posts.some((p) => p.slug === s))
if (missing.length) throw new Error('כרטיס בדף הבית בלי מאמר: ' + missing)

// max-image-preview:large מרשה לגוגל להציג תמונה גדולה ליד התוצאה. תגיות article רק במאמר: תאריכים, קטגוריה ונושאים (27.12)
const OG = { src: '/assets/brand/og.jpg', width: 1200, height: 630, alt: `הלוגו של ${NAME}` }
const head = ({ path, title, desc, image = OG, type = 'website', ld = [], noindex, article }) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${URL_}${path}">\n<meta name="robots" content="max-image-preview:large">`}
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${URL_}${path}">
<meta property="og:image" content="${URL_}${image.src}">
${image.width ? `<meta property="og:image:width" content="${image.width}">\n<meta property="og:image:height" content="${image.height}">\n` : ''}<meta property="og:image:alt" content="${esc(image.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:locale" content="he_IL">${article ? `
<meta property="article:published_time" content="${article.date}">
<meta property="article:modified_time" content="${article.updated || article.date}">
<meta property="article:section" content="${esc(article.category)}">
${(article.tags || []).map((x) => `<meta property="article:tag" content="${esc(gq(heb(x)))}">`).join('\n')}` : ''}
${ld.map((j) => `<script type="application/ld+json">${j.replace(/</g, '\\u003c')}</script>`).join('\n')}`

const crumbs = (...c) => JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], ...c].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: URL_ + p })) })
const text = (n) => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : n?.props ? text(n.props.children) : '')
// מידות של תמונה מקומית (webp או png), כדי שהטקסט לא יקפוץ כשהתמונה נטענת (22.12)
const dims = (src) => {
  const f = [join(ROOT, 'public', src), join(DIST, src)].find((x) => existsSync(x))
  if (!f) return {}
  const b = readFileSync(f)
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const c = b.toString('ascii', 12, 16)
    if (c === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) }
    if (c === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
    if (c === 'VP8L') { const n = b.readUInt32LE(21); return { width: 1 + (n & 0x3fff), height: 1 + ((n >>> 14) & 0x3fff) } }
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  return {}
}
// הצדדים של המאמר במחשב (הבעלים, 23.12): מימין באנר עם כל השירותים ("יותר מקצועי ויציג את השירותים"),
// ומשמאל שלושה מאמרים מאותו נושא. התמונה והכפתור בבאנר לפי הנושא.
// הקטגוריה לא מספיקה: ב"מדריכים" יש גם מפעלים וגם אירועים. מאמר חדש כותב topic בכותרת שלו (events, friday או factories). בלי topic ובלי מקום ברשימה, הוא נחשב מאמר על מפעלים
const EVENTS = new Set(['azkara-catering', 'bar-mitzvah-catering', 'bar-mitzvah-synagogue', 'birthday-catering-home', 'catering-kiryat-gat', 'corporate-event-catering', 'how-much-food-per-guest-event-catering', 'moroccan-event-catering', 'shabbat-chatan-catering', 'shabbat-chatan-menu'])
const topicOf = (p) => (['events', 'friday', 'factories'].includes(p.topic) ? p.topic : EVENTS.has(p.slug) ? 'events' : p.category === 'אוכל לשבת' ? 'friday' : 'factories')
const SERVICES = [['/factories', 'factory', 'הסעדה למפעלים'], ['/friday', 'tagine', 'מכירת שישי'], ['/events#company', 'briefcase', 'אירועי חברה'], ['/events#shabbat', 'challah', 'שבת חתן'], ['/events#azkara', 'flower', 'אזכרה'], ['/events#birthday', 'party', 'ימי הולדת']]
const banner = (p) => {
  const t = topicOf(p), [label, msg] = t === 'friday' ? ['להזמנה לשישי', 'היי, אשמח להזמין ממכירת שישי.'] : ['הצעת מחיר', `היי, קראתי באתר את המאמר "${p.title}" ואשמח להצעת מחיר.`]
  return `<div><div class="ap-p"><img src="/assets/img/banner/services-${t}.webp" alt="" width="720" height="520" loading="lazy"></div><div class="ap-c"><h2>השירותים שלנו</h2><ul>${SERVICES.map(([u, i, n]) => `<li><a href="${u}"><i class="hi hi-${i}" aria-hidden="true"></i><span>${n}</span><i class="hi hi-chevron-left" aria-hidden="true"></i></a></li>`).join('')}</ul><a class="btn btn--light" href="https://wa.me/972545437526?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener"><img src="/assets/icons/whatsapp.svg" alt="" width="20" height="20">${label}</a></div></div>`
}
// השלושה הבאים באותו נושא, במעגל: כך כל מאמר מקבל קישורים, גם הישנים. הכותרת קצרה: עד הנקודתיים, הפסיק או סימן השאלה
const sideOf = (p) => { const g = posts.filter((o) => topicOf(o) === topicOf(p)), i = g.indexOf(p); return [1, 2, 3].map((n) => g[(i + n) % g.length]).filter((o, n, a) => o !== p && a.indexOf(o) === n) }
const short = (t) => { const m = t.match(/^[^:,?]+\??/)[0].trim(); return m.length < 10 ? t : m }

const tpl = { article: read('templates/article.html'), blog: read('templates/blog.html'), nf: read('templates/404.html') }

// תגית שהיא שירות שלנו מובילה לעמוד השירות (tagBox)
const SERVICE_TAG = { 'הסעדה למפעלים': '/factories', 'מכירת שישי': '/friday', 'אירועים': '/events', 'קייטרינג לאירועים': '/events' }
for (const p of posts) {
  const toc = [], inBody = new Map(), pics = [{ src: p.cover, alt: gq(heb(p.coverAlt)), ...dims(p.cover) }]
  if (!p.coverAlt) throw new Error(`חסר coverAlt במאמר ${p.slug}`)
  for (const m of p.body.matchAll(/!\[[^\]]*\]\((https?:[^)\s]+)/g)) inBody.set(m[1], await local(m[1]))
  const h = React.createElement
  const body = tels(gqHtml(heb(renderToStaticMarkup(h(ReactMarkdown, {
    remarkPlugins: [remarkGfm],
    components: {
      h1: ({ children }) => h('h2', null, children),
      h2: ({ children }) => { const id = `s${toc.length + 1}`; toc.push([id, text(children)]); return h('h2', { id }, children) },
      img: ({ src, alt }) => { const u = /^https?:/.test(src) ? inBody.get(src) : src; if (!u) return null; pics.push({ src: u, alt: gq(heb(alt)), ...dims(u) }); return h('img', { src: u, ...(PICS[u] ? { srcSet: PICS[u].srcset, sizes: PICS[u].body } : {}), alt: alt || '', loading: 'lazy', ...dims(u) }) },
      // תמונה שעומדת לבדה בפסקה: figure, והטקסט שבמירכאות אחרי הכתובת הוא הכיתוב שמתחתיה: ![תיאור](/images/x.webp "כיתוב")
      p: ({ node, children }) => { const one = node.children.length === 1 && node.children[0].tagName === 'img' && node.children[0]; return one ? h('figure', null, children, one.properties.title ? h('figcaption', null, one.properties.title) : null) : h('p', null, children) },
      table: ({ children }) => h('div', { className: 'tw' }, h('table', null, children)),
      a: ({ href, children }) => h('a', /^https?:/.test(href) ? { href, target: '_blank', rel: 'noopener' } : { href }, children),
    },
  }, p.body)))))
  p.pics = pics
  let own = typeof p.jsonLd === 'string' && p.jsonLd.trim() ? p.jsonLd : JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, author: { '@type': 'Person', name: p.author || NAME }, publisher: { '@type': 'Organization', name: NAME }, image: URL_ + p.cover })
  // התמונות שגוגל מקבלת הן אלה שבאמת בעמוד: השער, ואחריו התמונות שבגוף. עד 27.12 נשארה כאן בחמישה מאמרים כתובת של שרת אחר
  const data = JSON.parse(own), art = (data['@graph'] || [data]).find((x) => /Article|BlogPosting/.test(x['@type']))
  art.image = pics.map((x) => ({ '@type': 'ImageObject', url: URL_ + x.src, width: x.width, height: x.height, caption: x.alt }))
  own = JSON.stringify(data)
  put(`blog/${p.slug}.html`, shrink(fill(tpl.article, {
    head: head({ path: `/blog/${p.slug}`, title: heb(p.seoTitle || p.title), desc: p.desc, image: pics[0], type: 'article', article: p, ld: [own, crumbs(['מאמרים', '/blog'], [p.title, `/blog/${p.slug}`])] }),
    title: esc(p.title), desc: esc(p.desc),
    // "רון בן שושן | פורסם: תאריך" (הבעלים, 22.12). התאריך הוא יום הפרסום
    meta: `${PHOTO[p.author] ? `<img class="av" src="${PHOTO[p.author]}"${rs(PHOTO[p.author], 'av')} alt="" width="40" height="40">` : `<span class="av" aria-hidden="true">${esc((p.author || NAME).trim()[0])}</span>`}<span class="lg-a"><span>${esc(p.author || NAME)}</span><span class="sep" aria-hidden="true">|</span><span>פורסם: <time datetime="${p.date}">${day(p.date)}</time></span></span>`,
    cover: `<img class="cv" src="${esc(p.cover)}"${rs(p.cover, 'cover')} alt="${esc(pics[0].alt)}"${pics[0].width ? ` width="${pics[0].width}" height="${pics[0].height}"` : ''} fetchpriority="high"${p.pos ? ` style="${p.pos}"` : ''}>`,
    su: encodeURIComponent(`${URL_}/blog/${p.slug}`), st: encodeURIComponent(p.title),
    body: faqBox(body) + tagBox(p),
    banner: banner(p),
    side: sideOf(p).map((o) => `<li><a href="/blog/${o.slug}"><img src="${esc(o.cover)}"${rs(o.cover, 'side')} alt="" loading="lazy"${o.pos ? ` style="${o.pos}"` : ''}><span>${esc(short(o.title))}</span><small>${esc(o.teaser)}</small></a></li>`).join(''),
    more: posts.filter((o) => o !== p && !sideOf(p).includes(o)).slice(0, 4).map((o) => o.card).join(''), // כרטיסים עם תמונה, כמו בדף הבית (הבעלים, 22.12)
  })))
}
// תגיות בסוף מאמר (27.12): כל תגית מובילה לעמוד השירות, או למאמר אחר שהתגית הזאת הכי מרכזית אצלו (המיקום שלה ברשימה). תגית בלי יעד לא מוצגת,
// ולא נוצר עמוד לכל תגית: עמודים כאלה ריקים מתוכן. קישור אחד לבד לא מוצג, הוא כבר נמצא בבאנר
function tagBox(p) {
  const seen = new Set(), L = []
  for (const t of p.tags || []) {
    const best = SERVICE_TAG[t] ? [] : posts.filter((x) => x !== p && x.tags?.includes(t) && !seen.has(`/blog/${x.slug}`)).sort((a, b) => a.tags.indexOf(t) - b.tags.indexOf(t))
    const u = SERVICE_TAG[t] || (best[0] && `/blog/${best[0].slug}`)
    if (u && !seen.has(u)) { seen.add(u); L.push(`<li><a href="${u}">${esc(gq(heb(t)))}</a></li>`) }
  }
  return L.length > 1 ? `<nav class="tg" aria-label="נושאים קשורים"><ul>${L.join('')}</ul></nav>` : ''
}
// שאלות נפוצות בסוף מאמר (הבעלים, 22.12): מ-"## שאלות נפוצות" ועד הכותרת הבאה נכנס לתיבה, וכל שאלה (###) לכרטיס
function faqBox(html) {
  return html.replace(/<h2 id="(s\d+)">(שאלות נפוצות[^<]*)<\/h2>([\s\S]*?)(?=<h2[ >]|$)/, (all, id, head, inner) => {
    const [pre, ...qs] = inner.split(/(?=<h3>)/)
    if (!qs.length) return all
    return `<section class="pf" aria-labelledby="${id}"><h2 id="${id}">${head}</h2>${pre.trim()}<div class="pf-l">${qs.map((x) => {
      const [, q, a] = x.match(/^<h3>([\s\S]*?)<\/h3>([\s\S]*)$/)
      return `<div class="pf-q"><h3>${q}</h3><div class="pf-a">${a.trim()}</div></div>`
    }).join('')}</div></section>`
  })
}
// 23.12: ארבעה נושאים במקום שלושה, ומה קוראים בכל אחד (היה 81 תווים)
const blogDesc = 'מדריכים של קייטרינג אלגריה: איך בוחרים ספק הסעדה למפעל, כמה אוכל להזמין לאירוע, מה מגישים בשבת חתן ובאזכרה, ומה קונים לשבת בקריית גת.'
put('blog.html', shrink(fill(tpl.blog, { head: head({ path: '/blog', title: `מאמרים - ${NAME}`, desc: blogDesc, ld: [crumbs(['מאמרים', '/blog'])] }), cards: posts.map((p) => p.card).join('') })))
put('404.html', shrink(fill(tpl.nf, { head: head({ path: '/', title: `העמוד לא נמצא - ${NAME}`, desc: '', noindex: true }) })))

// ---------- שאר העמודים ----------
const pages = readdirSync(SITE).filter((f) => f.endsWith('.html'))
// בדף הבית עד HOME_CARDS כרטיסים: הכרטיסים הקבועים מ-site/index.html נשארים לפי הסדר שלהם, ומאמרים חדשים ממלאים רק את המקומות הפנויים לפניהם (22.12). מאמר עם home: false (המאמר היומי, 27.12) נשאר בעמוד המאמרים ולא נכנס לדף הבית
const HOME_CARDS = 8
const kept = [...curated.keys()].map((s) => posts.find((p) => p.slug === s)).filter(Boolean)
const homeCards = [...posts.filter((p) => !curated.has(p.slug) && p.home !== false).slice(0, Math.max(0, HOME_CARDS - kept.length)), ...kept].map((p) => p.card).join('')
for (const f of pages) put(f, shrink(f === 'index.html' ? home.replace(/(<ul class="ar"[^>]*>)[\s\S]*?(<\/ul>)/, (m, a, b) => a + homeCards + b) : read(f)))

// מדיניות הביטולים לא נכנסת למפת האתר (22.12): עמוד משפטי שאין סיבה לקדם בחיפוש. העמוד עצמו נשאר וקישור אליו בפוטר.
const urls = [['/', 1], ...pages.filter((f) => f !== 'index.html' && f !== 'cancellation.html').map((f) => ['/' + f.replace('.html', '')]), ['/blog'], ...posts.map((p) => [`/blog/${p.slug}`, 0, p.updated || p.date])]
// תמונות במפת האתר (27.12): מה שמוצג בעמוד ויש לו תיאור. במאמר: השער ותמונות הגוף
const shots = (u) => {
  const p = posts.find((x) => u === `/blog/${x.slug}`)
  if (p) return p.pics.map((x) => x.src)
  const h = readFileSync(join(DIST, u === '/' ? 'index.html' : `${u.slice(1)}.html`), 'utf8')
  return [...new Set([...h.slice(h.indexOf('<main'), h.indexOf('</main>')).matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).filter((x) => /\salt="[^"]/.test(x)).map((x) => x.match(/\ssrc="([^"]+)"/)[1]).filter((s) => /^\/(assets\/img|images)\/.*\.(webp|jpe?g|png)$/.test(s)))]
}
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.map(([u, , d]) => `  <url><loc>${URL_}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}${shots(u).map((s) => `<image:image><image:loc>${URL_}${s}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`)
// books/ היא מערכת פנימית שמוגשת דרך rewrite ב-vercel.json
put('robots.txt', `User-agent: *\nAllow: /\nDisallow: /books\n\nSitemap: ${URL_}/sitemap.xml\n`)
console.log(`האתר נבנה: ${pages.length} עמודים, ${posts.length} מאמרים (${posts.length - curated.size} חדשים)`)
