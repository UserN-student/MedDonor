const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { once } = require('node:events')
const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'meddonor-'))
process.env.MEDDONOR_STORAGE = temp
const app = require('../server')
const { db } = require('../database/db')
const { today, seed } = require('../database/seed')
let server,
  base,
  cookie = ''
test.before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
test.after(() => {
  server.close()
  db.close()
  fs.rmSync(temp, { recursive: true, force: true })
})
async function request(url, method = 'GET', body, status = 200) {
  const result = await fetch(base + '/api/' + url, {
    method,
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (result.headers.has('set-cookie')) cookie = result.headers.get('set-cookie').split(';')[0]
  const data = await result.json()
  assert.equal(result.status, status, method + ' ' + url + ' ' + (data.error || ''))
  return data
}
const login = () => request('login', 'POST', { username: 'admin', password: 'Admin123' })
test('Доступ к страницам и API, неверный пароль и выход', async () => {
  for (const page of ['/', '/donors', '/donations', '/analytics', '/audit', '/donors/1']) {
    const res = await fetch(base + page, { redirect: 'manual' })
    assert.equal(res.headers.get('location'), '/login')
  }
  await request('records', 'GET', undefined, 401)
  await request('login', 'POST', { username: 'admin', password: 'incorrect' }, 401)
  await login()
  await request('me')
  await request('logout', 'POST', {})
  await request('audit', 'GET', undefined, 401)
})
test('Повторная инициализация сохраняет данные и даты согласованы', async () => {
  seed()
  await login()
  const { donors, donations } = await request('records')
  assert.equal(donors.length, 120)
  assert.equal(donations.length, 400)
  for (const v of donations) {
    const donor = donors.find((d) => d.id === v.donor_id)
    assert.ok(donor.birth <= donor.registered && donor.registered <= v.day && v.day <= today())
  }
})
const sample = {
  name: 'Донор Тестовый',
  birth: '1990-02-01',
  sex: 'М',
  blood: 'A',
  rh: '-',
  registered: '2023-01-01',
}
test('Карточка, донации, архив и журнал изменений', async () => {
  await login()
  const { id } = await request('donors', 'POST', sample, 201)
  const donor = 'donors/' + id
  const get = async () => (await request('records')).donors.find((d) => d.id === id)
  await request(donor, 'PUT', { ...sample, name: 'Изменённый Донор' })
  assert.equal((await get()).name, 'Изменённый Донор')
  const entry = { donor_id: id, day: today(), kind: 'Плазма', volume: 500 }
  const visit = await request('donations', 'POST', entry, 201)
  assert.equal((await get()).visits, 1)
  await request('donations/' + visit.id, 'PUT', { ...entry, volume: null, day: '2023-01-02' })
  assert.equal((await get()).last, '2023-01-02')
  await request(donor, 'PATCH', { archived: 1 })
  await request('donations', 'POST', entry, 400)
  assert.equal((await get()).visits, 1)
  await request(donor, 'PATCH', { archived: 0 })
  await request('donations/' + visit.id, 'DELETE', {}, 400)
  await request('donations/' + visit.id, 'DELETE', { confirm: true })
  assert.equal((await get()).last, null)
  assert.equal((await get()).visits, 0)
  assert.equal((await request('audit')).filter((a) => a.donor_id === id).length, 7)
})
test('Сервер отклоняет некорректные поля, ссылки и даты', async () => {
  await login()
  for (const fields of [
    { name: '' },
    { birth: '2023-02-29' },
    { rh: '1' },
    { blood: 'X' },
    { registered: '1988-01-01' },
  ])
    await request('donors', 'POST', { ...sample, ...fields }, 400)
  const entry = { donor_id: 1, day: today(), kind: 'Плазма' }
  for (const fields of [{ day: '2000-01-01' }, { volume: -1 }, { volume: 1.5 }, { kind: 'Прочее' }])
    await request('donations', 'POST', { ...entry, ...fields }, 400)
  await request('donations', 'POST', { ...entry, donor_id: 99999 }, 404)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
})
