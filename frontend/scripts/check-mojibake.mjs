import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const roots = [
  'src/features/cajero',
  'src/app/(cajero)',
  'src/features/comandas/components/ComandasScreen.tsx',
  'src/features/cobros/components/CobrosScreen.tsx',
  'src/features/caja/components/ModalBase.tsx',
  'src/shared/lib/utils.ts',
  'src/features/cajero/ui',
]

const badPatterns = [
  /Ã[\u0080-\u00BF]/g, // double-encoded UTF-8
  /Â(?=[\s:;,.!?])/g,
  /â€”|â€“|â€œ|â€�|â€™/g,
  /\uFFFD/g, // replacement char
  /Cargando�/g,
]

function walk(p) {
  const st = statSync(p)
  if (st.isDirectory()) return readdirSync(p).flatMap((f) => walk(join(p, f)))
  return [p]
}

const files = roots.flatMap((r) => {
  try { return walk(r) } catch { return [] }
}).filter((f) => /\.(ts|tsx|css|md)$/.test(f))

let failed = false
for (const f of files) {
  const text = readFileSync(f, 'utf8')
  for (const re of badPatterns) {
    re.lastIndex = 0
    const m = re.exec(text)
    if (m) {
      console.error(`MOJIBAKE ${f}: ${JSON.stringify(m[0])}`)
      failed = true
    }
  }
}
if (failed) process.exit(1)
console.log(`mojibake check ok (${files.length} files)`)
