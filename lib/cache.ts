import fs from 'fs'
import path from 'path'

const CACHE_DIR = '/tmp/vm-cache'

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true })
  }
}

function cacheFile(key: string): string {
  return path.join(CACHE_DIR, `${key}.json`)
}

export interface CacheEntry<T> {
  data: T
  cachedAt: string
}

export function writeCache<T>(key: string, data: T): void {
  try {
    ensureCacheDir()
    const entry: CacheEntry<T> = { data, cachedAt: new Date().toISOString() }
    fs.writeFileSync(cacheFile(key), JSON.stringify(entry), 'utf8')
  } catch {
    // non-fatal
  }
}

export function readCache<T>(key: string): CacheEntry<T> | null {
  try {
    const raw = fs.readFileSync(cacheFile(key), 'utf8')
    return JSON.parse(raw) as CacheEntry<T>
  } catch {
    return null
  }
}
