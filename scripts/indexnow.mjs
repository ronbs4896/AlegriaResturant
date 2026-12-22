// IndexNow (22.12.2026): מודיע לבינג, ליאנדקס ולשאר המנועים ש-IndexNow משתף ביניהם שעמודים באתר נוספו או השתנו.
// רץ לבד אחרי כל עלייה לאתר החי (.github/workflows/indexnow.yml), ושולח רק את העמודים שהשתנו בקומיט.
//
//   node scripts/indexnow.mjs --diff <מ-קומיט> <עד-קומיט>   העמודים שהשתנו בין שני קומיטים
//   node scripts/indexnow.mjs --all                         כל העמודים שבמפת האתר החי
//   node scripts/indexnow.mjs /blog/some-post /faq           עמודים מסוימים
//   --dry                                                   רק מדפיס, לא שולח
//
// המפתח הוא הקובץ public/<32 תווים>.txt. הבנייה מעתיקה אותו לשורש האתר, ושם המנועים בודקים אותו.
import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const HOST = 'www.alegriacatering.co.il', SITE = `https://${HOST}`
const ROOT = join(import.meta.dirname, '..')
const keyFile = readdirSync(join(ROOT, 'public')).find((f) => /^[a-f0-9]{32}\.txt$/.test(f))
if (!keyFile) throw new Error('אין קובץ מפתח ב-public/')
const KEY = keyFile.replace('.txt', ''), KEY_URL = `${SITE}/${keyFile}`

const args = process.argv.slice(2), dry = args.includes('--dry')
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function sitemap() {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text()
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
}

// שם הקובץ במאמר לא תמיד שווה לכתובת שלו: הכתובת היא slug מה-frontmatter
function slugOf(file, rev) {
  let text = ''
  try { text = git('show', `${rev}:${file}`) } catch { /* המאמר נמחק בקומיט הזה */ }
  return text.match(/^slug:\s*["']?([a-z0-9-]+)/m)?.[1] || file.split('/').pop().replace(/\.mdx?$/, '')
}

async function changed(from, to) {
  const files = git('diff', '--name-only', from, to).split('\n').filter(Boolean)
  const paths = new Set()
  let allPosts = false
  for (const f of files) {
    if (/^content\/blog\/[^/]+\.mdx?$/.test(f)) {
      // מאמר: העמוד שלו, וגם עמוד המאמרים ודף הבית, שבהם הכרטיס שלו
      const slug = slugOf(f, to) || slugOf(f, from)
      paths.add(`/blog/${slug}`).add('/blog').add('/')
    } else if (/^site\/[^/]+\.html$/.test(f)) {
      const name = f.slice(5, -5)
      paths.add(name === 'index' ? '/' : `/${name}`)
    } else if (f === 'scripts/build-site.mjs' || /^site\/templates\/(article|blog)\.html$/.test(f)) {
      allPosts = true
    }
  }
  if (allPosts) for (const u of await sitemap()) if (u === `${SITE}/blog` || u.startsWith(`${SITE}/blog/`)) paths.add(u.slice(SITE.length))
  const short = (r) => git('rev-parse', '--short', r).trim()
  console.log(`${files.length} קבצים השתנו בין ${short(from)} ל-${short(to)}`)
  return [...paths]
}

let paths
if (args.includes('--all')) paths = (await sitemap()).map((u) => u.slice(SITE.length) || '/')
else if (args.includes('--diff')) { const i = args.indexOf('--diff'); paths = await changed(args[i + 1], args[i + 2]) }
else paths = args.filter((a) => a.startsWith('/'))

const urls = [...new Set(paths)].map((p) => SITE + (p === '/' ? '/' : p))
if (!urls.length) { console.log('אין עמודים שהשתנו, לא נשלח כלום'); process.exit(0) }
console.log(urls.join('\n'))
if (dry) { console.log(`(--dry: לא נשלח. ${urls.length} עמודים)`); process.exit(0) }

// הפריסה החדשה יכולה להגיע לדומיין כמה שניות אחרי הדיווח. מחכים שהמפתח יופיע באתר החי
for (let i = 0; ; i++) {
  const r = await fetch(KEY_URL, { cache: 'no-store' }).catch(() => null)
  if (r?.ok && (await r.text()).trim() === KEY) break
  if (i === 12) throw new Error(`המפתח לא נמצא ב-${KEY_URL}`)
  await sleep(10_000)
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_URL, urlList: urls }),
})
console.log(`IndexNow: ${res.status} ${res.statusText}, ${urls.length} עמודים`)
// 200 ו-202 הם הצלחה (202 = המפתח עוד בבדיקה אצלם)
if (res.status !== 200 && res.status !== 202) { console.error(await res.text()); process.exit(1) }
