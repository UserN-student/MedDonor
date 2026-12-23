const path = require('node:path')
const fs = require('node:fs')
const { DatabaseSync } = require('node:sqlite')
const folder = process.env.MEDDONOR_STORAGE || path.join(__dirname, '../storage')
fs.mkdirSync(folder, { recursive: true })
const db = new DatabaseSync(path.join(folder, 'meddonor.sqlite'))
db.exec('PRAGMA foreign_keys=ON')
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))

function transaction(work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
module.exports = { db, transaction }
