const $ = (selector) => document.querySelector(selector)
const main = $('main'),
  dialog = $('dialog')
const [, section, record] = location.pathname.split('/')
const pages = {
  '': 'Главная',
  donors: 'Доноры',
  donations: 'Журнал донаций',
  analytics: 'Аналитика',
  audit: 'Журнал изменений',
}
const groups = { O: 'O (I)', A: 'A (II)', B: 'B (III)', AB: 'AB (IV)' }
const kinds = ['Цельная кровь', 'Плазма', 'Тромбоциты']
let donors, visits, byId, staff, today
const icons = {
  '': 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  donors:
    'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3a4 4 0 0 1 0 8m2 4q4 1 4 6',
  donations: 'M9 5H5v17h14V5h-4M9 2h6v5H9zM9 12h6m-6 5h6',
  analytics: 'M4 20V10m6 10V4m6 16v-7m5 7H2',
  audit: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  add: 'M12 5v14M5 12h14',
  person: 'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a8 7 0 0 1 13-5M16 19h6m-3-3v6',
  active: 'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a8 7 0 0 1 13-5M15 19l2 2 5-6',
  drop: 'M12 2C10 6 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0C19.5 11 14 6 12 2zM8 15q0 3 3 3',
  date: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1',
  logout: 'M10 3H4v18h6M10 12h12m-5-5 5 5-5 5',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  edit: 'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',
  delete: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  archive: 'M3 4h18v5H3zM5 9v12h14V9M10 13h4',
  restore: 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  next: 'M9 5l7 7-7 7',
  prev: 'M15 5l-7 7 7 7',
  arrow: 'M3 12h18m-6-6 6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
  menu: 'M3 5h18M3 12h18M3 19h18',
  sort: 'M8 20V4L4 8m12-4v16l4-4',
}
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`
}
function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
const num = (id) => String(id).padStart(5, '0')
const date = (value) => (value ? value.slice(0, 10).split('-').reverse().join('.') : '—')
const blood = (d) => `<span class="blood">${groups[d.blood]} ${d.rh === '-' ? '−' : '+'}</span>`
const state = (d) =>
  `<span class="state ${d.archived ? 'archived' : ''}">${d.archived ? 'Архивная' : 'Активная'}</span>`
const kind = (v) => `<span class="kind k${kinds.indexOf(v.kind)}">${v.kind}</span>`
const link = (d) => `<a class="name" href="/donors/${d.id}">${esc(d.name)}</a>`
const action = (title, symbol, call) =>
  `<button class="plain" type="button" aria-label="${title}" title="${title}" onclick="${call}">${icon(symbol)}</button>`
const quickDonor = `<button class="outline" onclick="donorForm()">${icon('person')}Добавить донора</button>`
const quickVisit = `<button onclick="visitForm()">${icon('add')}Новая донация</button>`
const exportButton = `<button class="outline" onclick="download()">${icon('export')}Экспорт CSV</button>`
function title(label, buttons = '', subtitle = '') {
  document.title = label + ' · MedDonor'
  return `<div class="top"><div><h1>${esc(label)}</h1>${subtitle}</div><div class="actions">${buttons}</div></div>`
}
function sidebar() {
  $('aside').innerHTML =
    `<div class="sidehead"><a class="brand" href="/"><img src="/assets/logo.svg" alt="">MedDonor</a><button class="plain" id="menu" aria-label="Меню" aria-expanded="false">${icon('menu')}</button></div>
 <nav>${Object.entries(pages)
   .map(
     ([path, label]) =>
       `<a class="${path === section ? 'active' : ''}" href="/${path}">${icon(path)}${label}</a>`,
   )
   .join('')}</nav>
 <div class="staff"><span class="initials">${esc(
   staff.name
     .split(' ')
     .map((s) => s[0])
     .join(''),
 )}</span><div>${esc(staff.name)}<small>Сотрудник</small></div>${action('Выйти', 'logout', 'logout()')}</div>`
  $('#menu').onclick = (e) =>
    e.currentTarget.setAttribute('aria-expanded', $('aside').classList.toggle('open'))
}
let timeout
function notify(message) {
  $('#toast').textContent = message
  $('#toast').hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(() => ($('#toast').hidden = true), 3200)
}
function errorMessage(error) {
  if (dialog.open && $('dialog output')) $('dialog output').textContent = error.message
  else notify(error.message)
}
window.addEventListener('unhandledrejection', (event) => errorMessage(event.reason))
async function api(url, method = 'GET', data) {
  let res
  try {
    res = await fetch('/api/' + url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  } catch {
    throw Error('Нет связи с сервером')
  }
  if (res.status === 401) {
    location.replace('/login')
    throw Error('Войдите заново')
  }
  const result = await res.json()
  if (!res.ok) throw Error(result.error || 'Ошибка сервера')
  return result
}
async function logout() {
  await api('logout', 'POST', {})
  location.replace('/login')
}
async function load() {
  const data = await api('records')
  donors = data.donors
  byId = new Map(donors.map((d) => [d.id, d]))
  visits = data.donations.map((v) => ({ ...v, donor: byId.get(v.donor_id) }))
  today = data.today
}
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload()
})
function csv(filename, rows) {
  function cell(value) {
    let text = String(value ?? '')
    if (/^[\s]*[=+@-]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  const body = rows.map((row) => row.map(cell).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF', body], { type: 'text/csv;charset=utf-8' }))
  a.download = filename + '-' + today + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
let download
