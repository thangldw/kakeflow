// SQL-level compatibility evidence only; this does not exercise Keychain or an installed upgrade.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

// SHA-256 of the v1.2.1 files, taken from the commit named in the file. The v1.2.1 tag no longer exists.
const baseline = JSON.parse(readFileSync(new URL('./v121-baseline.json', import.meta.url), 'utf8'))
const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const oldFiles = Object.keys(baseline.migrations).sort()
assert.equal(oldFiles.length, 69)
const db = new DatabaseSync(':memory:')
try {
  // Historical migrations edit writable_schema, as the native migration runner permits.
  db.enableDefensive?.(false)
  db.exec('PRAGMA foreign_keys=ON')
  for (const file of oldFiles) {
    const oldSql = readFileSync(file, 'utf8')
    assert.equal(sha256(oldSql), baseline.migrations[file], `Historical migration changed: ${file}`)
    db.exec(oldSql)
  }
  db.exec("INSERT INTO households(id,name) VALUES('rotation-fixture','Upgrade fixture'); INSERT INTO accounts(id,household_id,name,account_kind,account_subtype) VALUES('rotation-account','rotation-fixture','Fixture bank','ASSET','BANK')")
  const before = JSON.stringify({ households: db.prepare('SELECT * FROM households ORDER BY id').all(), accounts: db.prepare('SELECT * FROM accounts ORDER BY id').all() })
  const additions = readdirSync('src-tauri/migrations').filter(p => p.endsWith('.sql') && Number(p.slice(0,4)) > 69).sort()
  assert.equal(additions.length, 9)
  for (const file of additions) db.exec(readFileSync(`src-tauri/migrations/${file}`, 'utf8'))
  const after = JSON.stringify({ households: db.prepare('SELECT * FROM households ORDER BY id').all(), accounts: db.prepare('SELECT * FROM accounts ORDER BY id').all() })
  assert.equal(after, before, 'Existing household/account rows changed')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  const newConfig = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
  assert.equal(newConfig.identifier, baseline.identifier)
  // getrandom 0.3 renamed getrandom() to fill(); same operating-system source.
  // Lint attributes (added when unwrap/expect were forbidden) do not change behaviour; everything else must match.
  const withoutLintAttributes = (source) => source.replace(/#\[allow\([\s\S]*?\)\]\n/gu, '').replaceAll('getrandom::getrandom(', 'getrandom::fill(')
  assert.equal(sha256(withoutLintAttributes(readFileSync('src-tauri/src/key_store.rs', 'utf8'))), baseline.keyStoreSha256, 'key_store.rs changed')
  console.log('PASS: unchanged 69 historical migrations; 70–78 preserve synthetic household/account rows; integrity and foreign keys valid; app identifier unchanged and key-store source unchanged apart from lint attributes and the getrandom rename.')
  console.log('LIMIT: SQL fixture test, not SQLCipher, OS Keychain, document vault, or full installer upgrade proof.')
} finally {
  db.close()
}
