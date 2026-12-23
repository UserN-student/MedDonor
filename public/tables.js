const donorCols = [
  ['id', '№'],
  ['name', 'ФИО'],
  ['birth', 'Дата рождения'],
  ['blood', 'Группа'],
  ['rh', 'Резус'],
  ['visits', 'Донации'],
  ['last', 'Последняя донация'],
  ['archived', 'Статус'],
  ['', 'Действия'],
]
const visitCols = [
  ['id', '№'],
  ['day', 'Дата'],
  ['name', 'Донор'],
  ['blood', 'Группа'],
  ['kind', 'Тип донации'],
  ['volume', 'Объём, мл'],
  ['note', 'Примечание'],
  ['', 'Действия'],
]
const auditCols = [
  ['created_at', 'Дата и время'],
  ['staff', 'Сотрудник'],
  ['action', 'Действие'],
  ['name', 'Донор'],
  ['description', 'Подробности'],
]
const empty = '<div class="empty">Нет записей по заданным условиям</div>'
function table(headers, rows, labels = headers) {
  if (!rows.length) return empty
  const body = rows
    .map(
      (cells) =>
        `<tr>${cells.map((cell, i) => `<td data-label="${esc(labels[i])}">${cell}</td>`).join('')}</tr>`,
    )
    .join('')
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
}
function donorRow(d) {
  const tools =
    action('Изменить', 'edit', `donorForm(${d.id})`) +
    action(
      d.archived ? 'Восстановить' : 'В архив',
      d.archived ? 'restore' : 'archive',
      `archive(${d.id})`,
    )
  return [
    num(d.id),
    link(d),
    date(d.birth),
    groups[d.blood],
    d.rh,
    d.visits,
    date(d.last),
    state(d),
    `<div class="tools">${tools}</div>`,
  ]
}
function visitRow(v) {
  const tools =
    action('Изменить', 'edit', `visitForm(null,${v.id})`) +
    action('Удалить', 'delete', `removeVisit(${v.id})`)
  return [
    num(v.id),
    date(v.day),
    link(v.donor),
    blood(v.donor),
    kind(v),
    v.volume ?? '—',
    `<div class="note">${esc(v.note) || '—'}</div>`,
    `<div class="tools">${tools}</div>`,
  ]
}
function auditRow(a) {
  const when = new Date(a.created_at.replace(' ', 'T') + 'Z').toLocaleString('ru-RU')
  return [
    when,
    esc(a.staff),
    esc(a.action),
    link(a.donor),
    `<div class="note">${esc(a.description)}</div>`,
  ]
}
function options(values, selected) {
  return Object.entries(values)
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${String(selected) === v ? 'selected' : ''}>${esc(label)}</option>`,
    )
    .join('')
}
function filter(key, label, values) {
  return `<select aria-label="${label}" name="${key}"><option value="">${label}</option>${options(values)}</select>`
}
const period = () =>
  `<label>С<input type="date" name="from" max="${today}"></label><label>По<input type="date" name="to" max="${today}"></label>`
const normalize = (text) => text.toLowerCase().replaceAll('ё', 'е')
function matches(d, q) {
  return normalize(d.name).includes(q) || num(d.id).includes(q.replace(/^№\s*/, '') || '№')
}
function donorCSV(rows) {
  return [
    [
      'Номер',
      'ФИО',
      'Дата рождения',
      'Пол',
      'Группа крови',
      'Резус',
      'Телефон',
      'Почта',
      'Зарегистрирован',
      'Донации',
      'Последняя донация',
      'Статус',
      'Примечание',
    ],
    ...rows.map((d) => [
      num(d.id),
      d.name,
      date(d.birth),
      d.sex,
      groups[d.blood],
      d.rh === '+' ? 'Положительный' : 'Отрицательный',
      d.phone,
      d.email,
      date(d.registered),
      d.visits,
      date(d.last),
      d.archived ? 'Архивная' : 'Активная',
      d.note,
    ]),
  ]
}
function visitCSV(rows) {
  return [
    ['Номер', 'Дата', 'Номер донора', 'ФИО', 'Группа крови', 'Резус', 'Тип', 'Объём, мл', 'Примечание'],
    ...rows.map((v) => [
      num(v.id),
      date(v.day),
      num(v.donor_id),
      v.donor.name,
      groups[v.donor.blood],
      v.donor.rh === '+' ? 'Положительный' : 'Отрицательный',
      v.kind,
      v.volume,
      v.note,
    ]),
  ]
}
let refreshTable
async function registry() {
  const people = section === 'donors',
    audit = section === 'audit'
  const columns = people ? donorCols : audit ? auditCols : visitCols
  const render = people ? donorRow : audit ? auditRow : visitRow
  const auditData = audit ? (await api('audit')).map((a) => ({ ...a, donor: byId.get(a.donor_id) })) : []
  const filters = audit
    ? ''
    : filter('blood', 'Все группы', groups) +
      filter('rh', 'Любой Rh', { '+': 'Rh +', '-': 'Rh −' }) +
      (people
        ? filter('status', 'Все статусы', { 0: 'Активные', 1: 'Архивные' })
        : filter('kind', 'Все типы', Object.fromEntries(kinds.map((k) => [k, k]))) + period())
  main.innerHTML =
    title(pages[section], audit ? '' : exportButton + (people ? quickDonor : quickVisit)) +
    `<section class="panel flush">
 <form class="filters"><div class="search">${icon('search')}<input name="q" type="search" aria-label="Поиск" placeholder="${audit ? 'Донор или действие' : 'ФИО или номер'}"></div>${filters}<button type="reset" class="plain">Сбросить</button></form>
 <div id="grid"></div></section>`
  const form = $('.filters')
  let sort = 'id',
    direction = -1,
    page = 1
  const size = 12
  function draw() {
    const f = Object.fromEntries(new FormData(form))
    const q = normalize(f.q.trim())
    const data = people ? donors : audit ? auditData : visits
    const rows = data.filter((item) => {
      const d = people ? item : item.donor
      if (
        q &&
        !matches(d, q) &&
        !(audit && normalize(item.action + ' ' + item.description).includes(q)) &&
        !(!people && num(item.id).includes(q))
      )
        return false
      if (audit) return true
      if ((f.blood && d.blood !== f.blood) || (f.rh && d.rh !== f.rh)) return false
      if (people) return !f.status || String(d.archived) === f.status
      return (
        (!f.kind || item.kind === f.kind) &&
        (!f.from || item.day >= f.from) &&
        (!f.to || item.day <= f.to)
      )
    })
    const value = (item) => (!people && ['name', 'blood'].includes(sort) ? item.donor[sort] : item[sort])
    rows.sort((a, b) => {
      const x = value(a),
        y = value(b)
      if (x == null || y == null) return Number(x == null) - Number(y == null)
      return direction * (typeof x === 'number' ? x - y : x.localeCompare(y, 'ru'))
    })
    const count = Math.max(1, Math.ceil(rows.length / size))
    page = Math.min(page, count)
    const offset = (page - 1) * size
    const headers = columns.map(([key, label]) =>
      key
        ? `<button data-sort="${key}" class="sort">${label}${sort === key ? (direction === 1 ? ' ↑' : ' ↓') : icon('sort')}</button>`
        : label,
    )
    const result = table(
      headers,
      rows.slice(offset, offset + size).map(render),
      columns.map((c) => c[1]),
    )
    $('#grid').innerHTML =
      (f.from && f.to && f.from > f.to
        ? '<output class="empty">Начало периода позже окончания</output>'
        : result) +
      `<div class="pager"><span>${rows.length ? offset + 1 : 0}–${Math.min(offset + size, rows.length)} из ${rows.length}</span><button aria-label="Назад" class="outline" ${page === 1 ? 'disabled' : ''}>${icon('prev')}</button>${page} / ${count}<button aria-label="Вперёд" class="outline" ${page === count ? 'disabled' : ''}>${icon('next')}</button></div>`
    document.querySelectorAll('[data-sort]').forEach(
      (button) =>
        (button.onclick = () => {
          direction = sort === button.dataset.sort ? -direction : 1
          sort = button.dataset.sort
          page = 1
          draw()
        }),
    )
    document.querySelectorAll('.pager button').forEach(
      (button, i) =>
        (button.onclick = () => {
          page += i ? 1 : -1
          draw()
        }),
    )
    download = () => csv(people ? 'Доноры' : 'Донации', people ? donorCSV(rows) : visitCSV(rows))
  }
  form.onsubmit = (e) => e.preventDefault()
  form.oninput = () => {
    page = 1
    draw()
  }
  form.onreset = () => setTimeout(form.oninput, 0)
  refreshTable = draw
  draw()
}
function detail() {
  const d = byId.get(Number(record))
  if (!d) {
    main.innerHTML = title('Карточка не найдена') + '<a href="/donors">К реестру</a>'
    return
  }
  const age =
    Number(today.slice(0, 4)) - Number(d.birth.slice(0, 4)) - Number(today.slice(5) < d.birth.slice(5))
  const entries = visits.filter((v) => v.donor_id === d.id).sort((a, b) => b.day.localeCompare(a.day))
  const fields = [
    ['Дата рождения', date(d.birth)],
    ['Возраст', age],
    ['Пол', d.sex === 'М' ? 'Мужской' : 'Женский'],
    ['Группа и резус', blood(d)],
    ['Телефон', esc(d.phone)],
    ['Электронная почта', esc(d.email)],
    ['Дата регистрации', date(d.registered)],
    ['Последняя донация', date(d.last)],
  ]
  main.innerHTML =
    `<a class="back" href="/donors">${icon('prev')}Реестр доноров</a>` +
    title(
      d.name,
      `<button class="outline" onclick="donorForm(${d.id})">${icon('edit')}Изменить</button>${d.archived ? '' : `<button onclick="visitForm(${d.id})">${icon('add')}Новая донация</button>`}`,
      `<div class="sub">Донор № ${num(d.id)} ${state(d)}</div>`,
    ) +
    `<section class="panel"><div class="fields">${fields.map(([name, value]) => `<div><small>${name}</small>${value || '—'}</div>`).join('')}</div>
 <div class="split extra"><div><small>Примечание</small><div class="note">${esc(d.note) || '—'}</div></div><button class="plain" onclick="archive(${d.id})">${icon(d.archived ? 'restore' : 'archive')}${d.archived ? 'Восстановить' : 'В архив'}</button></div></section>
 <section class="panel flush"><h2 class="pad">История донаций · ${entries.length}</h2>${
   entries.length
     ? table(
         visitCols.map((c) => c[1]),
         entries.map(visitRow),
       )
     : '<div class="empty">Донаций пока нет</div>'
 }</section>`
}
