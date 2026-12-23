const charts = []
const palette = ['#ad2c49', '#e47380', '#efb277', '#8785ba']
const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']
function clearCharts() {
  charts.forEach((chart) => chart.destroy())
  charts.length = 0
}
function countBy(rows, values, field) {
  return values.map((value) => rows.filter((r) => r[field] === value).length)
}
function monthly(from, to) {
  const start = from.slice(0, 7),
    end = to.slice(0, 7)
  const months = []
  const cursor = new Date(start + '-01T00:00:00Z')
  while (cursor.toISOString().slice(0, 7) <= end) {
    months.push(cursor.toISOString().slice(0, 7))
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return months
}
function lastYear() {
  const end = new Date(today.slice(0, 7) + '-01T00:00:00Z')
  end.setUTCMonth(end.getUTCMonth() - 11)
  return end.toISOString().slice(0, 10)
}
function series(records, key, months) {
  const counts = new Map()
  for (const row of records) {
    const month = row[key].slice(0, 7)
    counts.set(month, (counts.get(month) || 0) + 1)
  }
  return months.map((month) => counts.get(month) || 0)
}
function kpis(values) {
  return `<div class="kpis">${values.map(([label, count, symbol], i) => `<div class="panel metric m${i}"><span>${icon(symbol)}</span><div><small>${label}</small><strong>${count}</strong></div></div>`).join('')}</div>`
}
function chartPanel(id, label, extra = '') {
  return `<section class="panel chart"><div class="split"><h2>${label}</h2>${extra}</div><div id="${id}" class="plot"></div></section>`
}
function graph(id, type, labels, values, label) {
  const el = $('#' + id)
  const total = values.reduce((a, b) => a + b, 0)
  if (!total) {
    el.innerHTML = '<div class="empty">Нет данных за период</div>'
    return
  }
  const ring = type === 'doughnut'
  const color = type === 'bar' ? '#7878ae' : palette[0]
  if (ring) {
    el.classList.add('ring')
    el.innerHTML = `<div class="disk"><canvas></canvas><div class="center"><strong>${total}</strong><small>${label}</small></div></div>
  <div class="legend">${labels.map((text, i) => `<div><i style="background:${palette[i]}"></i>${esc(text)}<b>${values[i]}</b><span>${Math.round((100 * values[i]) / total)}%</span></div>`).join('')}</div>`
  } else el.innerHTML = '<canvas></canvas>'
  const canvas = el.querySelector('canvas')
  canvas.setAttribute('aria-label', labels.map((key, i) => key + ' ' + values[i]).join(', '))
  const data = ring
    ? { data: values, backgroundColor: palette, borderWidth: 3, borderRadius: 3, hoverOffset: 3 }
    : {
        data: values,
        label,
        borderColor: color,
        borderWidth: type === 'bar' ? 0 : 2.6,
        backgroundColor: type === 'bar' ? color : '#b6314b0d',
        tension: 0.32,
        fill: true,
        pointBackgroundColor: 'white',
        pointRadius: 3.7,
        pointHoverRadius: 5,
        pointBorderWidth: 2,
        borderRadius: 5,
        maxBarThickness: 35,
        cubicInterpolationMode: 'monotone',
      }
  charts.push(
    new Chart(canvas, {
      type,
      data: { labels, datasets: [data] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        locale: 'ru-RU',
        animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 280 },
        plugins: { legend: { display: false }, tooltip: { displayColors: false, padding: 10 } },
        ...(ring
          ? { cutout: '73%' }
          : {
              interaction: { mode: 'index', intersect: false },
              scales: {
                x: {
                  border: { display: false },
                  grid: { display: false },
                  ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12, color: '#717789' },
                },
                y: {
                  beginAtZero: true,
                  border: { display: false, dash: [4, 4] },
                  grid: { color: '#eceef2', drawTicks: false },
                  ticks: { padding: 10, precision: 0, maxTicksLimit: 6, color: '#717789' },
                },
              },
            }),
      },
    }),
  )
}
function monthLabels(months) {
  return months.map(
    (m) => monthNames[Number(m.slice(5)) - 1] + (months.length > 12 ? ' ' + m.slice(2, 4) : ''),
  )
}
function dashboard() {
  clearCharts()
  const subtitle = new Date(today + 'T12:00:00').toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const recent = visits
    .slice(0, 6)
    .map((v) => [
      num(v.id),
      link(v.donor),
      blood(v.donor),
      kind(v),
      v.volume ? v.volume + ' мл' : '—',
      date(v.day),
    ])
  main.innerHTML =
    title('Главная', quickDonor + quickVisit, `<div class="sub current">${subtitle}</div>`) +
    kpis([
      ['Всего доноров', donors.length, 'donors'],
      ['Активные доноры', donors.filter((d) => !d.archived).length, 'active'],
      ['Всего донаций', visits.length, 'drop'],
      ['За текущий месяц', visits.filter((v) => v.day.startsWith(today.slice(0, 7))).length, 'date'],
    ]) +
    `<div class="chartgrid">${chartPanel('trend', 'Динамика донаций', '<small>12 месяцев</small>')}${chartPanel('groups', 'Группы крови доноров')}</div>
 <section class="panel flush"><div class="split pad"><h2>Последние донации</h2><a href="/donations">Весь журнал ${icon('arrow')}</a></div>
 ${table(['№', 'Донор', 'Группа крови', 'Тип донации', 'Объём', 'Дата'], recent)}</section>`
  const months = monthly(lastYear(), today)
  graph('trend', 'line', monthLabels(months), series(visits, 'day', months), 'Донации')
  graph(
    'groups',
    'doughnut',
    Object.values(groups),
    countBy(donors, Object.keys(groups), 'blood'),
    'доноров',
  )
}
function summarize(from, to) {
  const within = (day) => day >= from && day <= to
  const selected = visits.filter((v) => within(v.day))
  const registered = donors.filter((d) => within(d.registered))
  const previously = new Set(visits.filter((v) => v.day < from).map((v) => v.donor_id))
  const counts = new Map()
  for (const v of selected) counts.set(v.donor_id, (counts.get(v.donor_id) || 0) + 1)
  const participants = donors.filter((d) => counts.has(d.id))
  const repeat = participants.filter((d) => previously.has(d.id)).length
  const top = participants
    .slice()
    .sort((a, b) => counts.get(b.id) - counts.get(a.id) || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 10)
  return { selected, registered, participants, repeat, top, counts }
}
function analytics() {
  main.innerHTML =
    title('Аналитика', exportButton) +
    `<form class="panel filters" id="period">${period()}<button type="button" class="outline" id="year">12 месяцев</button><button type="button" class="plain" id="all">За всё время</button></form>
 <div id="report"></div>`
  const form = $('#period')
  const start = form.elements.from,
    end = form.elements.to
  const earliest = donors.map((d) => d.registered).sort()[0] || today
  function setPeriod(value) {
    start.value = value
    end.value = today
    draw()
  }
  function draw() {
    clearCharts()
    const from = start.value || earliest,
      to = end.value || today
    const area = $('#report')
    if (from > to || to > today || !form.checkValidity()) {
      area.innerHTML = '<output>Проверьте даты начала и окончания периода</output>'
      download = () => notify('Проверьте период')
      return
    }
    const { selected, registered, participants, repeat, top, counts } = summarize(from, to)
    const months = monthly(from < earliest ? earliest : from, to)
    const primary = participants.length - repeat
    const summary = [
      ['Донации', selected.length, 'drop'],
      ['Первичные доноры', primary, 'person'],
      ['Повторные доноры', repeat, 'active'],
      ['Новые регистрации', registered.length, 'donors'],
    ]
    const topRows = top.map((d, i) => [i + 1, link(d), blood(d), counts.get(d.id)])
    area.innerHTML =
      kpis(summary) +
      `<div class="chartgrid">${chartPanel('trend', 'Донации по месяцам')}${chartPanel('types', 'Типы донаций')}
 ${chartPanel('new', 'Регистрация доноров')}${chartPanel('groups', 'Группы крови участников')}
 <section class="panel flush"><h2 class="pad">Самые активные доноры</h2>${table(['Место', 'Донор', 'Группа', 'Донации'], topRows)}</section>${chartPanel('rh', 'Резус-фактор участников')}</div>`
    const visitsByMonth = series(selected, 'day', months)
    const newByMonth = series(registered, 'registered', months)
    const types = countBy(selected, kinds, 'kind')
    const groupCounts = countBy(participants, Object.keys(groups), 'blood')
    const rhCounts = countBy(participants, ['+', '-'], 'rh')
    graph('trend', 'line', monthLabels(months), visitsByMonth, 'Донации')
    graph('new', 'bar', monthLabels(months), newByMonth, 'Новые доноры')
    graph('types', 'doughnut', kinds, types, 'донаций')
    graph('groups', 'doughnut', Object.values(groups), groupCounts, 'участников')
    graph('rh', 'doughnut', ['Rh +', 'Rh −'], rhCounts, 'участников')
    download = () =>
      csv('Сводка', [
        ['Период', date(from), date(to)],
        ...summary.map(([key, n]) => [key, n]),
        ['Участники', participants.length],
        ...kinds.map((k, i) => [k, types[i]]),
        ...Object.values(groups).map((g, i) => [g, groupCounts[i]]),
        ['Rh +', rhCounts[0]],
        ['Rh −', rhCounts[1]],
        [],
        ['Месяц', 'Донации', 'Регистрации'],
        ...months.map((m, i) => [m, visitsByMonth[i], newByMonth[i]]),
        [],
        ['Номер', 'Донор', 'Донации'],
        ...top.map((d) => [num(d.id), d.name, counts.get(d.id)]),
      ])
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    draw()
  }
  form.onchange = draw
  $('#year').onclick = () => setPeriod(lastYear())
  $('#all').onclick = () => setPeriod(earliest)
  setPeriod(lastYear())
}
