const bcrypt = require('bcryptjs')
const { db, transaction } = require('./db')

function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const kinds = ['Цельная кровь', 'Плазма', 'Тромбоциты']

function seed(anchor = today()) {
  if (db.prepare('PRAGMA user_version').get().user_version) return
  let state = 173
  function random(n) {
    state = (state * 16807) % 2147483647
    return Math.floor((state * n) / 2147483647)
  }
  function pick(list) {
    return list[random(list.length)]
  }
  const ago = (days) => new Date(Date.parse(anchor) - days * 86400000).toISOString().slice(0, 10)
  const surnames =
    'Волков Смирнов Петров Мельников Власов Соколов Новиков Орлов Попов Миронов Васильев Козлов Лебедев Зайцев Фомин Белов Морозов Воробьёв Егоров Чернов Никитин Осипов Тарасов Борисов Макаров Крылов Степанов Цветков Виноградов Шилов Романов Гусев Фролов Быков Марков Сафонов Лапин Ершов Дмитриев Куликов'.split(
      ' ',
    )
  const men =
    'Алексей Антон Иван Михаил Дмитрий Илья Сергей Максим Роман Артём Павел Никита Кирилл Егор Олег Денис'.split(
      ' ',
    )
  const women =
    'Мария Анна Ирина Елена Екатерина Дарья Ксения Евгения София Ольга Полина Татьяна Наталья Антонина Валерия Алина'.split(
      ' ',
    )
  const fathers =
    'Андреев Иванов Дмитриев Романов Александров Павлов Максимов Сергеев Алексеев Антонов Олегов Николаев'.split(
      ' ',
    )
  const donors = []
  for (let i = 0; i < 120; i++) {
    const female = random(2)
    const name =
      surnames[i % 40] +
      (female ? 'а ' : ' ') +
      pick(female ? women : men) +
      ' ' +
      pick(fathers) +
      (female ? 'на' : 'ич')
    const blood = pick(['O', 'O', 'O', 'O', 'A', 'A', 'A', 'A', 'A', 'B', 'B', 'B', 'AB'])
    const rh = random(6) ? '+' : '-'
    const count = (i % 8) - (i < 40 && i % 8 >= 4 ? 1 : 0)
    const archived = i % 17 === 2 ? 1 : 0
    let days = archived ? 240 + random(150) : random(172)
    if (i === 7) days = 0
    const entries = []
    for (let j = 0; j < count; j++) {
      const kind = pick([kinds[0], kinds[0], kinds[0], kinds[1], kinds[1], kinds[2]])
      const volume = kind === kinds[0] ? 450 : kind === kinds[1] ? pick([500, 550, 600]) : null
      entries.push({ day: ago(days), kind, volume })
      days += 65 + random(65)
    }
    const registered = count
      ? ago((Date.parse(anchor) - Date.parse(entries.at(-1).day)) / 86400000 + random(24))
      : ago(random(180))
    donors.push({
      name,
      birth: ago(8400 + random(12600)),
      sex: female ? 'Ж' : 'М',
      blood,
      rh,
      registered,
      archived,
      entries,
    })
  }
  const visits = []
  transaction(() => {
    db.prepare('INSERT INTO users(username,password_hash,full_name) VALUES(?,?,?)').run(
      'admin',
      bcrypt.hashSync('Admin123', 10),
      'Анна Соколова',
    )
    const add = db.prepare(
      'INSERT INTO donors(name,birth,sex,blood,rh,registered,archived,phone,email) VALUES(?,?,?,?,?,?,?,?,?)',
    )
    for (const d of donors.sort((a, b) => a.registered.localeCompare(b.registered))) {
      const n = visits.length + donors.indexOf(d) + 1
      const id = add.run(
        d.name,
        d.birth,
        d.sex,
        d.blood,
        d.rh,
        d.registered,
        d.archived,
        '+7 (000) 000-' +
          String(n)
            .padStart(4, '0')
            .replace(/(..)(..)/, '$1-$2'),
        'donor' + n + '@example.invalid',
      ).lastInsertRowid
      for (const entry of d.entries) visits.push({ ...entry, id })
    }
    const addVisit = db.prepare('INSERT INTO donations(donor_id,day,kind,volume) VALUES(?,?,?,?)')
    for (const v of visits.sort((a, b) => a.day.localeCompare(b.day)))
      addVisit.run(v.id, v.day, v.kind, v.volume)
    db.exec('PRAGMA user_version=1')
  })
}
module.exports = { seed, today, kinds }
