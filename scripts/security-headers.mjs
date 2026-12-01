// Writes the nginx headers every page is sent with: nginx-security-headers.conf
// plus a Content-Security-Policy made for this build. Run after `npm run
// build` (the Dockerfile does), and prints to stdout:
//
//   VITE_API_URL=https://api.example.org node scripts/security-headers.mjs
//
// The pages have a few inline scripts (app.html's self-repair, the theme, the
// homepage's signed-in check). The policy allows exactly those, by the hash
// of each one found in dist/, and no other inline script, so text a teacher
// typed could never run as code. Reads the built files, so it can't go stale.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi

/** The inline scripts a page runs: no src, and not a data block (JSON-LD). */
export function inlineScripts(html) {
  const out = []
  // Comments can mention <script>; browsers don't run those.
  for (const [, attrs, code] of html
    .replace(/<!--[\s\S]*?-->/g, '')
    .matchAll(SCRIPT)) {
    if (/\bsrc\s*=/i.test(attrs)) continue
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]
    if (
      type &&
      !/^(module|text\/javascript|application\/javascript)$/i.test(type)
    )
      continue
    out.push(code)
  }
  return out
}

export function policy(pages, apiOrigin) {
  const hashes = new Set()
  for (const html of pages) {
    for (const code of inlineScripts(html)) {
      const hash = createHash('sha256').update(code, 'utf8').digest('base64')
      hashes.add(`'sha256-${hash}'`)
    }
  }
  return [
    `default-src 'self'`,
    `script-src 'self' ${[...hashes].sort().join(' ')}`.trim(),
    // Styles are set inline all over (widths, positions); they can't run code.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self' data:`,
    `media-src 'self' blob:`,
    `connect-src 'self' ${apiOrigin}`,
    `worker-src 'self'`,
    `manifest-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-src 'none'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.html'))
    .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const api = process.env.VITE_API_URL
  if (!api) throw new Error('VITE_API_URL is not set')
  const pages = htmlFiles('dist')
  if (pages.length === 0) throw new Error('dist/ has no pages: build first')
  const csp = policy(pages, new URL(api).origin)
  process.stdout.write(
    `${readFileSync('nginx-security-headers.conf', 'utf8').trimEnd()}\n` +
      `add_header Content-Security-Policy "${csp}";\n`,
  )
}
