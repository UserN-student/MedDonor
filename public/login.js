const form = document.querySelector('form')
form.onsubmit = async (event) => {
  event.preventDefault()
  const button = form.querySelector('button')
  const error = form.querySelector('output')
  error.textContent = ''
  button.disabled = true
  try {
    const result = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    })
    if (result.ok) location.replace('/')
    else error.textContent = (await result.json()).error
  } catch {
    error.textContent = 'Не удалось подключиться к серверу'
  } finally {
    button.disabled = false
  }
}
