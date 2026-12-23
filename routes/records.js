const router = require('express').Router()
const { db, transaction } = require('../database/db')
const { today, kinds } = require('../database/seed')

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}
function text(value, max, required = false) {
  if (value == null && !required) return ''
  check(
    typeof value === 'string' && value.trim().length <= max && (!required || value.trim()),
    'Проверьте заполнение текстовых полей',
  )
  return value.trim()
}
function date(value) {
  check(
    typeof value === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value) &&
      value > '0000-12-31' &&
      value <= today(),
    'Укажите существующую дату не позднее сегодняшней',
  )
  return value
}
function getDonor(id) {
  const donor = db.prepare('SELECT * FROM donors WHERE id=?').get(id)
  check(donor, 'Карточка донора не найдена', 404)
  return donor
}
function log(req, id, action, description) {
  db.prepare('INSERT INTO audit_log(user_id,donor_id,action,description) VALUES(?,?,?,?)').run(
    req.session.staff.id,
    id,
    action,
    description,
  )
}
function donorFields(data) {
  const name = text(data.name, 160, true)
  check(name.length >= 2, 'Укажите ФИО')
  check(['М', 'Ж'].includes(data.sex), 'Укажите пол')
  check(
    ['O', 'A', 'B', 'AB'].includes(data.blood) && ['+', '-'].includes(data.rh),
    'Проверьте группу крови и резус-фактор',
  )
  const email = text(data.email, 160)
  const phone = text(data.phone, 40)
  check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Проверьте адрес электронной почты')
  check(!phone || (/^[\d+() -]+$/.test(phone) && /\d/.test(phone)), 'Проверьте телефон')
  return [name, date(data.birth), data.sex, data.blood, data.rh, phone, email, text(data.note, 1500)]
}

router.get('/records', (req, res) => {
  const donors = db
    .prepare(
      `SELECT d.*,count(v.id) AS visits,max(v.day) AS last
 FROM donors d LEFT JOIN donations v ON v.donor_id=d.id GROUP BY d.id ORDER BY d.id DESC`,
    )
    .all()
  const donations = db.prepare('SELECT * FROM donations ORDER BY id DESC').all()
  res.json({ donors, donations, today: today() })
})
router.get('/audit', (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT a.*,u.full_name AS staff FROM audit_log a
 JOIN users u ON u.id=a.user_id ORDER BY a.id DESC`,
      )
      .all(),
  )
})
router.post('/donors', (req, res) => {
  const data = req.body || {}
  const registered = date(data.registered ?? today())
  const fields = donorFields(data)
  check(fields[1] <= registered, 'Дата рождения позже даты регистрации')
  const id = transaction(() => {
    const id = db
      .prepare(
        `INSERT INTO donors(name,birth,sex,blood,rh,phone,email,note,registered)
   VALUES(?,?,?,?,?,?,?,?,?)`,
      )
      .run(...fields, registered).lastInsertRowid
    log(req, id, 'Регистрация донора', 'Создана карточка')
    return id
  })
  res.status(201).json({ id })
})
router.put('/donors/:id', (req, res) => {
  const donor = getDonor(req.params.id)
  const fields = donorFields(req.body || {})
  check(fields[1] <= donor.registered, 'Дата рождения позже даты регистрации')
  transaction(() => {
    db.prepare(
      'UPDATE donors SET name=?,birth=?,sex=?,blood=?,rh=?,phone=?,email=?,note=? WHERE id=?',
    ).run(...fields, donor.id)
    log(req, donor.id, 'Изменение карточки', 'Обновлены данные донора')
  })
  res.json({ id: donor.id })
})
router.patch('/donors/:id', (req, res) => {
  const donor = getDonor(req.params.id)
  const archived = req.body?.archived
  check([0, 1].includes(archived), 'Неизвестный статус')
  check(archived !== donor.archived, 'Статус уже изменился', 409)
  transaction(() => {
    db.prepare('UPDATE donors SET archived=? WHERE id=?').run(archived, donor.id)
    log(
      req,
      donor.id,
      archived ? 'Архивирование' : 'Восстановление',
      archived ? 'Карточка в архиве' : 'Карточка активна',
    )
  })
  res.json({ id: donor.id })
})
function getVisit(id) {
  const visit = db.prepare('SELECT * FROM donations WHERE id=?').get(id)
  check(visit, 'Донация не найдена', 404)
  return visit
}
function saveVisit(req, res) {
  const old = req.params.id ? getVisit(req.params.id) : null
  const data = req.body || {}
  check(Number.isSafeInteger(data.donor_id), 'Выберите донора')
  const donor = getDonor(data.donor_id)
  check(
    !donor.archived || donor.id === old?.donor_id,
    'Для новой донации восстановите карточку из архива',
  )
  const day = date(data.day)
  check(day >= donor.registered, 'Дата донации раньше регистрации донора')
  check(kinds.includes(data.kind), 'Укажите тип донации')
  const volume = data.volume ?? null
  check(
    volume === null || (Number.isSafeInteger(volume) && volume > 0),
    'Объём должен быть целым положительным числом',
  )
  const fields = [donor.id, day, data.kind, volume, text(data.note, 1500)]
  const id = transaction(() => {
    let id
    if (old) {
      id = old.id
      db.prepare('UPDATE donations SET donor_id=?,day=?,kind=?,volume=?,note=? WHERE id=?').run(
        ...fields,
        id,
      )
    } else {
      id = db
        .prepare('INSERT INTO donations(donor_id,day,kind,volume,note) VALUES(?,?,?,?,?)')
        .run(...fields).lastInsertRowid
    }
    const transfer = old && old.donor_id !== donor.id ? ' · прежний донор №' + old.donor_id : ''
    log(
      req,
      donor.id,
      old ? 'Изменение донации' : 'Регистрация донации',
      '№' + id + ' · ' + data.kind + ' · ' + day.split('-').reverse().join('.') + transfer,
    )
    return id
  })
  res.status(old ? 200 : 201).json({ id })
}
router.post('/donations', saveVisit)
router.put('/donations/:id', saveVisit)
router.delete('/donations/:id', (req, res) => {
  const v = getVisit(req.params.id)
  check(req.body?.confirm === true, 'Подтвердите удаление')
  transaction(() => {
    db.prepare('DELETE FROM donations WHERE id=?').run(v.id)
    log(
      req,
      v.donor_id,
      'Удаление донации',
      '№' + v.id + ' · ' + v.kind + ' · ' + v.day.split('-').reverse().join('.'),
    )
  })
  res.json({ ok: true })
})
module.exports = router
