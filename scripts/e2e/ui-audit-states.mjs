// Rà soát các trạng thái mà ui-audit-full.mjs không đi qua (sửa giao diện đợt 4): danh sách dài, menu ở
// hàng cuối, chọn nhiều, sửa trong ô, cookie thật, trang không tải được, ô nhập sai, cài đặt chưa lưu,
// sai PIN. Mỗi bước chụp ảnh, chạy layout-checks.mjs và kiểm tra hành vi; có lỗi thì thoát mã 1.
//
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/ui-audit-states.mjs <nhóm> <thư-mục-ảnh>
// Nhóm: list (thanh bên, tìm nhanh), tables (hai bảng quản lý), page (cookie, lỗi tải, khóa),
// settings. Các nhóm không phụ thuộc nhau, chạy song song được.
/* global window, document */
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, lockOverlayPage, passVault, typePin } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(import.meta.dirname, '../..')
const group = process.argv[2]
const outDir = resolve(process.argv[3] ?? join(tmpdir(), 'tabby-ui-states'))
mkdirSync(outDir, { recursive: true })
const vi = JSON.parse(readFileSync(join(repo, 'src/renderer/src/i18n/vi.json'), 'utf8'))
const T = (key) => key.split('.').reduce((o, p) => o[p], vi)

const site = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Set-Cookie', [
    `sid=${'abcdef1234567890'.repeat(4)}; HttpOnly; Path=/`,
    'theme=dark; Path=/; Max-Age=864000',
    'lang=vi; Path=/; SameSite=Lax',
  ])
  res.end('<!doctype html><title>Hộp thư đến</title><h1>Trang thử</h1>')
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const port = site.address().port
// Cổng vừa đóng: kết nối bị từ chối ngay.
const probe = createServer()
await new Promise((r) => probe.listen(0, '127.0.0.1', r))
const closed = probe.address().port
await new Promise((r) => probe.close(r))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-states-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(5000)
const errors = []
const wait = (ms = 350) => page.waitForTimeout(ms)
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(w, h)
    },
    [w, h],
  )
  await wait()
}
const shot = async (name, view = page) => {
  const file = join(outDir, `${group}-${name}.png`)
  if (process.platform === 'linux') {
    const b = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].getContentBounds(),
    )
    const crop = `${b.width}x${b.height}+${b.x}+${b.y}`
    execFileSync('import', ['-window', 'root', '-crop', crop, '+repage', file])
  } else await view.screenshot({ path: file })
  for (const p of await checkLayout(view)) errors.push(`${name}: ${p}`)
}
const step = async (name, fn) => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    errors.push(`${name}: ${String(e.message).split('\n').slice(0, 4).join(' ')}`)
    await shot(`loi-${name.replaceAll(' ', '-')}`).catch(() => {})
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
    await wait()
  }
}
const btn = (key, root = page) => root.getByRole('button', { name: T(key), exact: true }).first()
const item = (name) => page.getByRole('menuitem', { name, exact: true })
const row = (text) => page.locator('.account-row', { hasText: text }).first()
const settings = async (key) => {
  if (!(await page.locator('.settings-dialog').count())) await btn('activity.settings').click()
  await page
    .locator('.settings-nav')
    .getByRole('button', { name: T(key), exact: true })
    .click()
  await wait()
}

await size(1280, 860)
await wait(1000)
await page
  .getByRole('button', { name: 'Bắt đầu', exact: true })
  .click({ timeout: 1500 })
  .catch(() => {})
await passVault(page)
if (group === 'tables')
  await step('chua co tai khoan', async () => {
    await page.evaluate(() =>
      window.api.createAccountType({ name: 'Trống', homeUrl: 'http://127.0.0.1/', color: null }),
    )
    await page.reload()
    await btn('activity.accounts').click()
    await wait(600)
    await page.getByText(T('accounts.noAccounts'), { exact: true }).waitFor()
    await shot('01-chua-co-tai-khoan')
    await page.keyboard.press('Escape')
  })
await page.evaluate(
  async ([port, n]) => {
    const api = window.api
    const t = await api.createAccountType({
      name: 'Hộp thư công việc',
      homeUrl: `http://127.0.0.1:${port}/`,
      color: null,
    })
    for (let i = 1; i <= n; i++)
      await api.createAccount({
        typeId: t.id,
        nickname: i === 3 ? 'Tài khoản bán hàng khu vực miền Bắc' : `Thư ${i}`,
        username: `user${i}@congty-rat-dai.vn`,
        notes: i % 2 ? 'Ghi chú khách VIP dài dòng để xem cắt chữ' : '',
        tags: i % 3 ? ['ban-hang'] : ['ho-tro', 'vip', 'uu-tien'],
      })
    for (let i = 1; i <= 3; i++)
      await api.createProxy({
        name: `Proxy ${i}`,
        protocol: 'http',
        host: `10.0.0.${i}`,
        port: 8080,
        username: 'u',
        password: 'p',
        notes: '',
      })
    const list = await api.listAccounts()
    await api.updateAccounts([list[1].id], { proxyId: (await api.listProxies())[0].id })
  },
  [port, group === 'page' || group === 'settings' ? 5 : 60],
)
await page.reload()
await page.waitForSelector('.sidebar-content')
await wait(600)

if (group === 'list') {
  await step('menu hang cuoi', async () => {
    const box = await page.locator('.sidebar-scroll').boundingBox()
    await page.mouse.click(box.x + 100, box.y + box.height - 12, { button: 'right' })
    await wait()
    await shot('01-menu-hang-cuoi')
    await page.keyboard.press('Escape')
  })
  await step('menu bang ban phim', async () => {
    await page.locator('.account-item').nth(20).locator('.account-row').click()
    await page.keyboard.press('Shift+F10')
    await page.locator('.menu-list').waitFor()
    await wait()
    await shot('02-menu-nut')
    await page.keyboard.press('Escape')
  })
  await step('chon nhieu chuot phai', async () => {
    for (const t of ['Thư 4)', 'Thư 5)', 'Thư 6)']) await row(t).click({ modifiers: ['Control'] })
    await row('Thư 5)').click({ button: 'right' })
    await item('Xóa 3 tài khoản').waitFor()
    await shot('03-chuot-phai-nhieu')
    await page.keyboard.press('Escape')
  })
  await step('khong xoa tai khoan bi an', async () => {
    await page.locator('.tree-filter-input').fill('Thư 5')
    await wait()
    await shot('04-loc-khi-dang-chon')
    assert.match(await page.locator('.selection-bar-count').innerText(), /1/)
    await page.locator('.tree-filter-input').fill('')
    await page
      .locator('.selection-bar')
      .getByRole('button', { name: T('selection.clear') })
      .click()
  })
  await step('phim mui ten', async () => {
    await row('Thư 1)').click()
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown')
    await wait()
    const text = await page.evaluate(() => document.activeElement?.textContent)
    assert.match(text, /#41 /)
    await page.keyboard.press('Home')
    await shot('05-mui-ten')
  })
  await step('bang loc', async () => {
    await page.locator('.filter-button').click()
    await wait()
    await shot('06-bang-loc')
    await page.keyboard.press('Escape')
    await page
      .locator('.filter-button[aria-expanded="true"]')
      .click({ timeout: 500 })
      .catch(() => {})
  })
  await step('ctrl k chuot dung yen', async () => {
    await page.mouse.move(640, 300)
    await wait()
    await page.keyboard.press('Control+K')
    await wait(500)
    const options = page.locator('.palette-results [role="option"]')
    assert.equal(await options.first().getAttribute('aria-selected'), 'true')
    await shot('07-ctrl-k')
    await page.keyboard.press('Escape')
  })
}

if (group === 'tables') {
  const cell = (n, col) =>
    page.locator('.accounts-table tr[aria-selected]').nth(n).locator(`[data-col="${col}"]`)
  await btn('activity.accounts').click()
  await wait(600)
  await step('chuot phai', async () => {
    await cell(1, 'label').click({ button: 'right' })
    await item(T('accounts.menu.openProxy')).waitFor()
    await shot('02-chuot-phai')
    await page.keyboard.press('Escape')
  })
  await step('sua trong o', async () => {
    await cell(0, 'label').click()
    await wait(600)
    await cell(0, 'label').click()
    await page.locator('.cell-editor input').waitFor()
    await shot('03-sua-ten')
    await page.keyboard.press('Control+A')
    await page.keyboard.type('Tên mới')
    await page.keyboard.press('Enter')
    await page.locator('.cell-editor').waitFor({ state: 'detached' })
    assert.equal(await cell(0, 'label').innerText(), 'Tên mới')
  })
  await step('o sai', async () => {
    await cell(0, 'tags').click()
    await wait(600)
    await cell(0, 'tags')
      .click()
      .catch(() => {})
    await page.locator('.cell-editor input').waitFor()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('n'.repeat(41))
    await page.keyboard.press('Enter')
    await page.locator('.cell-error').waitFor()
    await shot('04-o-sai')
    await page.keyboard.press('Escape')
    await wait()
    assert.equal(await page.locator('.cell-editor').count(), 0)
    assert.equal(await cell(0, 'tags').innerText(), 'ban-hang')
  })
  await step('chon proxy trong o', async () => {
    await cell(2, 'proxy').click()
    await wait(600)
    await cell(2, 'proxy').click()
    const select = page.locator('.cell-editor select')
    await select.waitFor()
    await wait()
    await select.selectOption({ label: 'Proxy 2' })
    await wait(600)
    assert.match(await cell(2, 'proxy').innerText(), /Proxy 2/)
    await shot('05-chon-proxy')
  })
  await step('chon hang khong nhay', async () => {
    await page.keyboard.press('Escape')
    const before = await cell(5, 'id').boundingBox()
    await cell(5, 'id').click()
    await cell(8, 'id').click({ modifiers: ['Shift'] })
    const after = await cell(5, 'id').boundingBox()
    assert.equal(after.y, before.y)
    await cell(6, 'id').click({ button: 'right' })
    await item('Xóa 4 tài khoản').waitFor()
    await shot('06-chon-nhieu')
    await page.keyboard.press('Escape')
  })
  await step('phim cuoi bang', async () => {
    await page.keyboard.press('End')
    await wait()
    await page.keyboard.press('Shift+F10')
    await wait()
    await shot('07-cuoi-bang')
    await page.keyboard.press('Escape')
  })
  await step('900', async () => {
    await size(900, 600)
    await shot('08-900')
    const box = await page.locator('.accounts-table-scroll').boundingBox()
    await page.mouse.click(box.x + 200, box.y + box.height - 25, { button: 'right' })
    await wait()
    await shot('09-900-menu')
    await page.keyboard.press('Escape')
    await size(1280, 860)
  })
  await step('nhap dup mo', async () => {
    await page.keyboard.press('Home')
    await wait()
    await cell(3, 'label').dblclick()
    await wait(900)
    assert.equal(await page.locator('.accounts-table').count(), 0)
  })
  await step('bang proxy', async () => {
    await btn('activity.proxies').click()
    await wait(600)
    const p = (n, col) =>
      page.locator('.proxies-table tr[aria-selected]').nth(n).locator(`[data-col="${col}"]`)
    await p(0, 'name').click()
    await p(1, 'name').click({ modifiers: ['Control'] })
    await p(1, 'name').click({ button: 'right' })
    await shot('10-proxy-chuot-phai')
    await page.keyboard.press('Escape')
    await p(0, 'address').click()
    await page.keyboard.press('F2')
    await page.locator('.cell-editor').waitFor()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('sai')
    await page.keyboard.press('Enter')
    await page.locator('.cell-error').waitFor()
    await shot('11-proxy-o-sai')
    await page.keyboard.press('Escape')
    await btn('proxies.importExport').click()
    await item(T('proxies.paste')).click()
    await page.locator('dialog[open] textarea').fill('http://a:b@1.2.3.4:80\nsai dong')
    await shot('12-dan-proxy')
    await page.keyboard.press('Escape')
  })
}

if (group === 'page') {
  await row('Thư 1)').dblclick()
  await wait(1000)
  const navigate = (url) =>
    page.evaluate(async (url) => {
      const a = (await window.api.listAccounts()).find((x) => x.nickname === 'Thư 1')
      await window.api.navigateTab(a.id, url).catch(() => {})
    }, url)
  const pageText = () =>
    app.evaluate(async ({ webContents }) => {
      const found = webContents.getAllWebContents().find((w) => w.getURL().startsWith('data:'))
      return found ? found.executeJavaScript('document.body.innerText') : null
    })
  await step('cookie', async () => {
    await btn('cookies.button').click()
    await wait(600)
    await btn('cookies.export').click()
    await wait()
    await shot('01-cookie-xuat')
    await page.keyboard.press('Escape')
    for (const key of ['cookies.add', 'cookies.import']) {
      await btn(key).click()
      await wait()
      await shot(`02-${key.split('.')[1]}`)
      await page.keyboard.press('Escape')
      await wait()
      assert.ok(await btn(key).isVisible(), 'Esc phải lùi về danh sách')
    }
    await page.keyboard.press('Escape')
  })
  await step('trang khong tai duoc', async () => {
    await navigate(`http://127.0.0.1:${closed}/`)
    await wait(1200)
    await shot('03-loi-tai')
    assert.match(await pageText(), /Không tải được trang[\s\S]*không trả lời[\s\S]*Thử lại/)
    assert.equal(
      await page.getByLabel(T('address.label')).inputValue(),
      `http://127.0.0.1:${closed}/`,
    )
    await navigate(`http://127.0.0.1:${port}/`)
    await wait(900)
    assert.equal(await pageText(), null)
  })
  await step('zoom 900', async () => {
    await page.evaluate(async () => {
      const a = (await window.api.listAccounts()).find((x) => x.nickname === 'Thư 1')
      await window.api.zoomTab(a.id, 'in')
    })
    await size(900, 600)
    await shot('04-zoom-900')
    const w = (await page.locator('.address-input-wrap').boundingBox()).width
    assert.ok(w > 120, `ô địa chỉ chỉ còn ${Math.round(w)}px`)
    await size(1280, 860)
  })
  await step('sai PIN', async () => {
    await page.evaluate(() => window.api.enablePin('246813'))
    await btn('activity.lock').click()
    const lock = await lockOverlayPage(app)
    await wait(700)
    await typePin(lock, '111111', lock.locator('.lock-form'))
    await wait(900)
    await shot('05-sai-pin', lock)
    const box = () => lock.evaluate(() => document.activeElement?.id)
    assert.match(await box(), /-1$/, 'con trỏ phải về ô đầu')
    await lock.locator('.pin-box').nth(4).click()
    assert.match(await box(), /-1$/, 'bấm ô 5 khi còn trống phải về ô đầu')
    const [r, g] = await lock.evaluate(() =>
      window
        .getComputedStyle(document.querySelector('.lock-form .field-error'))
        .color.match(/\d+/g)
        .map(Number),
    )
    assert.ok(r > g + 40, 'câu báo sai PIN phải màu đỏ')
  })
}

if (group === 'settings') {
  await step('tab va ram', async () => {
    await settings('tabSettings.open')
    const boxes = page.locator('.tab-settings input')
    await boxes.nth(0).fill('0')
    await boxes.nth(2).fill('95')
    await btn('tabSettings.save').click()
    await wait()
    await shot('01-o-sai')
    assert.equal(await page.locator('.tab-settings [role="alert"]').count(), 2)
    await boxes.nth(0).fill('15')
    await boxes.nth(2).fill('50')
    await btn('tabSettings.save').click()
    await wait()
    await page
      .locator('.settings-footer')
      .getByText(T('tabSettings.saved'), { exact: true })
      .waitFor()
    await shot('02-da-luu')
    await boxes.nth(0).fill('16')
    await page.keyboard.press('Escape')
    await wait()
    await shot('03-chua-luu')
    await btn('settings.stay').click()
    assert.equal(await boxes.nth(0).inputValue(), '16')
    await page.locator('.settings-nav button').first().click()
    await btn('settings.discard').click()
    assert.equal(await boxes.count(), 0)
  })
  await step('mcp', async () => {
    await settings('mcp.open')
    await page.locator('#mcp-port').fill('99')
    await btn('common.save', page.locator('.settings-footer')).click()
    await wait()
    await shot('04-mcp-cong-sai')
    await page.locator('.settings-nav button').first().click()
    await btn('settings.discard').click()
  })
  await step('do ram', async () => {
    await settings('metrics.open')
    await shot('05-do-ram')
  })
  await step('doi pin', async () => {
    await page.evaluate(() => window.api.enablePin('246813'))
    await page.reload()
    await page.waitForSelector('.sidebar-content')
    await settings('security.open')
    await btn('security.pinChange').click()
    await wait()
    await shot('06-doi-pin')
  })
}

await app.close()
site.close()
for (const e of errors) console.log('  ✗', e)
console.log(errors.length ? `${group}: ${errors.length} lỗi` : `${group}: đạt`)
process.exit(errors.length ? 1 : 0)
