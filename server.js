const express = require('express')
const session = require('express-session')
const bcrypt = require('bcryptjs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { db } = require('./database/db')
const { seed, today } = require('./database/seed')
seed()
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  if (
    !['GET', 'HEAD'].includes(req.method) &&
    (req.get('sec-fetch-site') === 'cross-site' || !req.is('application/json'))
  )
    return res.status(403).json({ error: 'Недопустимый запрос' })
  next()
})
app.use('/assets', express.static(path.join(__dirname, 'public')))
app.get('/chart.js', (req, res) =>
  res.sendFile(path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js')),
)
app.use(express.json({ limit: '32kb' }))
app.use(
  session({
    name: 'meddonor.sid',
    secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600000 },
  }),
)
app.get('/login', (req, res) =>
  req.session.staff ? res.redirect('/') : res.sendFile(path.join(__dirname, 'login.html')),
)
app.post('/api/login', async (req, res, next) => {
  const { username, password } = req.body || {}
  const user =
    typeof username === 'string' &&
    db.prepare('SELECT * FROM users WHERE username=?').get(username.trim())
  if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Проверьте логин и пароль' })
  }
  req.session.regenerate((error) => {
    if (error) return next(error)
    req.session.staff = { id: user.id, name: user.full_name }
    res.json({ ok: true })
  })
})
app.use((req, res, next) => {
  if (req.session.staff) return next()
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Войдите в систему' })
  res.redirect('/login')
})
app.post('/api/logout', (req, res) =>
  req.session.destroy(() => {
    res.clearCookie('meddonor.sid')
    res.json({ ok: true })
  }),
)
app.get('/api/me', (req, res) => res.json({ ...req.session.staff, today: today() }))
app.use('/api', require('./routes/records'))
app.get(['/','/donors','/donors/:id','/donations','/analytics','/audit'],(req,res)=>res.sendFile(path.join(__dirname,'index.html')))
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status = err.status || 500
  if (status === 500) console.error(err)
  res
    .status(status)
    .json({
      error: err.type
        ? 'Проверьте формат и размер данных'
        : status === 500
          ? 'Не удалось выполнить операцию'
          : err.message,
    })
})
if (require.main === module) {
  const port = Number(process.env.PORT || 3004)
  app.listen(port, 'localhost', () => console.log('MedDonor http://localhost:' + port))
}
module.exports = app

