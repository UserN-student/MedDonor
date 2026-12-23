function input(label, name, value = '', type = 'text', required = false, max = 160) {
  const attrs = `name="${name}" ${required ? 'required' : ''}`
  return `<label>${label}${type === 'area' ? `<textarea ${attrs} maxlength="1500" rows="3">${esc(value)}</textarea>` : `<input ${attrs} type="${type}" value="${esc(value)}" ${type === 'date' ? `max="${today}"` : type === 'number' ? 'min="1" step="1"' : `maxlength="${max}"`}>`}</label>`
}
function select(label, name, values, value) {
  return `<label>${label}<select name="${name}" required><option value="">Выберите</option>${options(values, value)}</select></label>`
}
function popup(heading, body, submit, save, message) {
  dialog.innerHTML = `<form><div class="split"><h2>${heading}</h2>${action('Закрыть', 'close', 'dialog.close()')}</div>
 ${body}<output role="alert"></output><div class="actions"><button type="button" class="outline" onclick="dialog.close()">Отмена</button><button type="submit">${submit}</button></div></form>`
  dialog.showModal()
  const form = $('dialog form')
  form.onsubmit = async (event) => {
    event.preventDefault()
    const button = form.querySelector('button[type=submit]')
    button.disabled = true
    form.querySelector('output').textContent = ''
    try {
      const next = await save(Object.fromEntries(new FormData(form)))
      dialog.close()
      if (next) {
        location.href = next
        return
      }
      await load()
      if (record) detail()
      else if (section) refreshTable()
      else dashboard()
      notify(message)
    } catch (error) {
      errorMessage(error)
    } finally {
      button.disabled = false
    }
  }
}
function donorForm(id) {
  const d = byId.get(id) || {}
  const fields =
    input('Фамилия, имя, отчество', 'name', d.name, 'text', true) +
    `<div class="pair">${input('Дата рождения', 'birth', d.birth, 'date', true)}${select('Пол', 'sex', { М: 'Мужской', Ж: 'Женский' }, d.sex)}
 ${select('Группа крови', 'blood', groups, d.blood)}${select('Резус-фактор', 'rh', { '+': 'Положительный (+)', '-': 'Отрицательный (−)' }, d.rh)}
 ${input('Телефон', 'phone', d.phone, 'tel', false, 40)}${input('Электронная почта', 'email', d.email, 'email')}</div>` +
    (id ? '' : input('Дата регистрации', 'registered', today, 'date', true)) +
    input('Примечание', 'note', d.note, 'area')
  popup(
    id ? 'Изменить карточку' : 'Новый донор',
    fields,
    id ? 'Сохранить' : 'Добавить донора',
    async (data) => {
      const result = await api(id ? 'donors/' + id : 'donors', id ? 'PUT' : 'POST', data)
      if (!id) return '/donors/' + result.id
    },
    'Карточка обновлена',
  )
}
function archive(id) {
  const d = byId.get(id)
  const label = d.archived ? 'Восстановить' : 'В архив'
  popup(
    d.archived ? 'Восстановить карточку?' : 'Перенести карточку в архив?',
    `<p>${esc(d.name)} · № ${num(id)}</p><p>История донаций сохранится.</p>`,
    label,
    async () => {
      await api('donors/' + id, 'PATCH', { archived: d.archived ? 0 : 1 })
    },
    d.archived ? 'Карточка восстановлена' : 'Карточка перенесена в архив',
  )
}
function visitForm(donorId, visitId) {
  const visit = visits.find((v) => v.id === visitId) || {}
  let selected = byId.get(donorId || visit.donor_id)
  const caption = (d) => d.name + ' · № ' + num(d.id)
  const finder = donorId
    ? `<div class="chosen">${esc(caption(selected))} ${blood(selected)}</div>`
    : `<label>Донор<input type="search" id="finder" value="${selected ? esc(caption(selected)) : ''}" placeholder="Начните вводить ФИО или номер" autocomplete="off" required></label><div id="matches" hidden></div>`
  const fields =
    finder +
    input('Дата донации', 'day', visit.day || today, 'date', true) +
    `<div class="pair">${select('Тип донации', 'kind', Object.fromEntries(kinds.map((k) => [k, k])), visit.kind)}
 ${input('Объём, мл (необязательно)', 'volume', visit.volume, 'number')}</div>` +
    input('Примечание', 'note', visit.note, 'area')
  popup(
    visitId ? 'Изменить донацию' : 'Новая донация',
    fields,
    visitId ? 'Сохранить' : 'Зарегистрировать',
    async (data) => {
      if (!selected) throw Error('Выберите донора из списка')
      data.donor_id = selected.id
      data.volume = data.volume ? Number(data.volume) : null
      await api(visitId ? 'donations/' + visitId : 'donations', visitId ? 'PUT' : 'POST', data)
    },
    visitId ? 'Донация изменена' : 'Донация зарегистрирована',
  )
  if (donorId) return
  const finderInput = $('#finder'),
    results = $('#matches')
  function suggest() {
    const q = normalize(finderInput.value.trim())
    const rows = donors
      .filter((d) => (!d.archived || d.id === visit.donor_id) && matches(d, q))
      .slice(0, 8)
    results.hidden = false
    results.innerHTML =
      rows
        .map(
          (d) =>
            `<button type="button" class="plain" data-id="${d.id}">${esc(caption(d))} ${blood(d)}</button>`,
        )
        .join('') || '<small>Доноры не найдены</small>'
    results.querySelectorAll('button').forEach(
      (button) =>
        (button.onclick = () => {
          selected = byId.get(Number(button.dataset.id))
          finderInput.value = caption(selected)
          results.hidden = true
          $('dialog [name=day]').focus()
        }),
    )
  }
  finderInput.oninput = () => {
    selected = null
    suggest()
  }
  finderInput.onfocus = () => {
    if (!selected) suggest()
  }
  finderInput.onkeydown = (event) => {
    if (event.key === 'Enter' && !selected) {
      event.preventDefault()
      if (results.children.length === 1) results.querySelector('button')?.click()
      else results.querySelector('button')?.focus()
    }
  }
}
function removeVisit(id) {
  const v = visits.find((v) => v.id === id)
  popup(
    'Удалить донацию № ' + num(id) + '?',
    `<p>${esc(v.donor.name)} · ${date(v.day)}</p><p>Запись будет удалена из журнала и статистики. Отменить удаление нельзя.</p>`,
    'Удалить',
    async () => {
      await api('donations/' + id, 'DELETE', { confirm: true })
    },
    'Донация удалена',
  )
}
