async function start() {
  staff = await api('me')
  sidebar()
  await load()
  if (!section) return dashboard()
  if (section === 'analytics') return analytics()
  if (record) return detail()
  return registry()
}
start().catch((error) => {
  main.innerHTML = `<p>${esc(error.message)}</p><button onclick="location.reload()">Повторить</button>`
})
