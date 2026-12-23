const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

// Вычисления графиков не требуют браузера или экземпляра Chart.js.
const context = vm.createContext({
  donors: [
    { id: 1, registered: '2024-10-01' },
    { id: 2, registered: '2025-01-15' },
    { id: 3, registered: '2025-02-01' },
  ],
  visits: [
    { donor_id: 1, day: '2024-12-01' },
    { donor_id: 1, day: '2025-01-01' },
    { donor_id: 2, day: '2025-01-31' },
    { donor_id: 2, day: '2025-03-31' },
  ],
})
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/charts.js'), 'utf8'), context)
test('Аналитика учитывает обе границы периода, каждого участника считает один раз', () => {
  const report = context.summarize('2025-01-01', '2025-03-31')
  assert.equal(report.selected.length, 3)
  assert.equal(report.participants.length, 2)
  assert.equal(report.repeat, 1)
  assert.equal(report.registered.length, 2)
  assert.equal(report.top[0].id, 2)
  assert.equal(report.counts.get(2), 2)
})
test('Переход между годами, месяцы без донаций и пустой период', () => {
  const months = context.monthly('2024-12-31', '2025-03-01')
  assert.deepEqual(Array.from(months), ['2024-12', '2025-01', '2025-02', '2025-03'])
  assert.deepEqual(Array.from(context.series(context.visits, 'day', months)), [1, 2, 0, 1])
  const report = context.summarize('2025-02-01', '2025-02-28')
  assert.equal(report.participants.length, 0)
  assert.equal(report.registered.length, 1)
})
