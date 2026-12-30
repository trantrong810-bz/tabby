// Lưu tài khoản ở mọi tab (docs/plans/luu-tai-khoan-moi-tab.md): chạy app thật với các trang giả mang tên
// miền thật (máy chủ HTTPS cục bộ, mọi tên miền trỏ về đó), đi hết các nhánh của flow. Số trong ngoặc là số ô
// của flow. Sau mỗi lần lưu kiểm tra hai nguyên tắc: A, vẫn xem đúng trang đó; B, không tab nào khác bị đụng
// (cùng địa chỉ, không tải lại).
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/luu-tai-khoan-moi-tab.mjs
/* global window */
import { _electron as electron } from 'playwright-core'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { startFakeSites } from './fake-sites.mjs'
import { SANDBOX_ARGS, electronPath, passVault, mainWindow } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const work = mkdtempSync(join(tmpdir(), 'tabby-luu-'))
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const site = await startFakeSites(work)
const { loads } = site
let app
let page
const start = async () => {
  app = await electron.launch({
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${join(work, 'data')}`,
      '--disable-gpu',
      ...site.args,
      ...SANDBOX_ARGS,
    ],
    env: site.env,
  })
  page = await mainWindow(app)
  page.setDefaultTimeout(8000)
  await passVault(page)
}
const call = (method, ...args) =>
  page.evaluate(([method, args]) => window.api[method](...args), [method, args])
const until = async (fn, ms = 9000) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await fn()
    if (value || Date.now() > end) return value
    await page.waitForTimeout(100)
  }
}
const tab = async (id) => (await call('listTabs')).tabs.find((t) => t.id === id)
const active = async () => {
  const { tabs, activeId } = await call('listTabs')
  const browser = tabs.find((t) => t.id === activeId)
  return {
    browser: activeId,
    page: browser?.activePageId,
    url: browser?.url,
    title: browser?.title,
  }
}
const settled = async (id) => until(async () => (await tab(id))?.pages.every((p) => !p.loading))
/** Mở trang phụ, trả id trang. */
const openPage = async (id, url) => {
  const before = (await tab(id)).pages.map((p) => p.id)
  await call('openPageFromInput', id, url)
  const added = await until(async () =>
    (await tab(id)).pages.find((p) => !before.includes(p.id) && p.url === url),
  )
  await settled(id)
  return added.id
}
const go = async (id, url) => {
  await call('navigateTab', id, url)
  await until(async () => (await tab(id)).url === url)
  await settled(id)
}
const cookies = async (id) =>
  (await call('listCookies', id)).map((c) => `${c.domain} ${c.name}=${c.value}`).sort()
const accountIds = async () => (await call('listAccounts')).map((a) => a.id)
const saveOf = async (id, pageId) => (await tab(id))?.pageSaves[pageId]
const saved = async (id, pageId, account) =>
  until(async () => {
    const save = await saveOf(id, pageId)
    return save?.kind === 'account' && save.accountId === account
  })
const saveButton = () => page.locator('.save-account > button')
const dialog = (name) => page.getByRole('dialog', { name })
const press = (name) =>
  page.locator('dialog[open] .dialog-footer').getByRole('button', { name }).click()
const picker = () => page.locator('.toolbar .picker-id').first().innerText()

const focusedPages = () =>
  app.evaluate(({ webContents }) =>
    webContents.getAllWebContents().flatMap((wc) => (wc.isFocused() ? [wc.getURL()] : [])),
  )
/** Mọi trang của mọi trình duyệt, trừ trang đang lưu. */
const others = async (pageId) =>
  (await call('listTabs')).tabs
    .flatMap((t) => t.pages.map((p) => [t.id, p.id, p.url, p.title]))
    .filter((p) => p[1] !== pageId)
/** Làm `act`, rồi kiểm tra A và B. `moved`: tab đổi sang tài khoản mới. `reloads`: các trang của tài khoản
 *  được cập nhật tải lại. Trả id tài khoản. */
const saving = async (name, act, { moved, homeReset, reloads = [] } = {}) => {
  const was = await active()
  const rest = await others(was.page)
  const slot = (await tab(was.browser)).slot
  const known = await accountIds()
  loads.length = 0
  await act()
  const done = await until(async () => {
    const now = await active()
    const save = (await tab(now.browser))?.pageSaves[now.page]
    return (
      save?.kind === 'account' && (moved ? now.browser !== was.browser : true) && save.accountId
    )
  })
  await settled((await active()).browser)
  await page.waitForTimeout(300)
  const now = await active()
  check(
    `${name}: A, still on the same page`,
    now.url === was.url && now.title === was.title,
    JSON.stringify([was, now]),
  )
  // Máy chậm thì hộp thoại đóng muộn. Có con trỏ rồi còn chờ thêm: hình chiếu của trang tắt sau 200 ms.
  await until(async () => same(await focusedPages(), [was.url]))
  await page.waitForTimeout(300)
  const focused = await focusedPages()
  check(`${name}: A, the page has the focus`, same(focused, [was.url]), String(focused) || 'none')
  const kept = (await others(now.page)).filter((p) => !homeReset || p[1] !== was.page)
  check(`${name}: B, no other tab changed`, same(kept, rest), JSON.stringify([rest, kept]))
  // Trang ẩn của app tự đọc hạn mức Muse, không phải tab nào của người dùng.
  const loaded = loads.filter((url) => url !== 'https://muse.ai/').sort()
  const expected = [
    ...(moved ? [was.url] : []),
    ...(homeReset ? [homeReset] : []),
    ...reloads,
  ].sort()
  check(`${name}: still in the same browser`, (await tab(now.browser)).slot === slot)
  check(`${name}: B, nothing else was loaded`, same(loaded, expected), String(loads))
  check(
    `${name}: the picker follows`,
    Boolean(await until(async () => (await picker()) === `#${done}`)),
  )
  check(`${name}: no Save button left`, (await saveButton().count()) === 0)
  return { id: done, created: !known.includes(done) }
}

await start()
const types = await call('listAccountTypes')
const typeId = (name) => types.find((t) => t.name === name).id
const muse = await call('createAccount', { typeId: typeId('Muse'), nickname: 'Muse A' })
await page.reload()
await page.waitForSelector('.open-blank')
await call('openTab', muse.id)
await until(async () => (await tab(muse.id))?.url === 'https://muse.ai/')
await settled(muse.id)
check('3: no Save button on the account of the browser', (await saveButton().count()) === 0)
await go(muse.id, 'https://muse.ai/?u=m1')

// Trang đăng nhập Google (4, 5).
await openPage(muse.id, 'https://accounts.google.com/v3/signin')
check('5: no Save button on the Google sign-in page', (await saveButton().count()) === 0)

// Chắc chắn chưa đăng nhập (10b, 12).
const FB = 'https://www.facebook.com/'
const shopPage = await openPage(muse.id, `${FB}shop`)
check(
  '9: the button names the type',
  (await saveButton().getAttribute('aria-label')) === 'Lưu tài khoản Facebook',
)
await saveButton().click()
await dialog('Chưa đăng nhập Facebook').waitFor()
check(
  '12: the type name has its icon',
  (await page.locator('dialog h2 .type-text .type-icon').count()) === 1,
)
await press('Đóng')
check('12: nothing saved', (await accountIds()).length === 1)

// Lưu tại chỗ từ tab phụ (16b, 23, 24).
await go(muse.id, `${FB}shop?u=an`)
const an = (await saving('24', () => saveButton().click())).id
check(
  '23: only cookies of the site',
  same(await cookies(an), ['.facebook.com c_user=an', '.facebook.com xs=an']),
  String(await cookies(an)),
)
check('24: sign-in tools are back', await page.locator('.toolbar').isVisible())

// Hai trang cùng loại: tab mới của Facebook đã là #an (2a).
const second = await openPage(muse.id, `${FB}groups`)
check('2a: another tab of the saved login needs no Save', await saved(muse.id, second, an))

// Người khác đăng nhập (25a, 26): cả hai tab cùng chưa lưu, lưu một tab thì phải chuyển (16a, 17b, 18, 19).
await go(muse.id, `${FB}groups?u=binh`)
await until(async () => (await saveOf(muse.id, second))?.kind === 'unsaved')
check(
  '26: another person brings the button back',
  (await saveOf(muse.id, second))?.kind === 'unsaved',
)
check(
  '26: the saved account keeps its login',
  (await cookies(an)).includes('.facebook.com c_user=an'),
)
await saveButton().click()
await dialog('Lưu và mở lại trang này?').waitFor()
await press('Hủy')
check(
  '18: Cancel saves nothing',
  (await accountIds()).length === 2 && (await tab(muse.id)).activePageId === second,
)
const binh = await saving(
  '19',
  async () => {
    await saveButton().click()
    await press('Lưu và mở lại')
  },
  { moved: true },
)
check(
  '19: opened as the new account, signed in',
  (await tab(binh.id))?.title === 'www.facebook.com: binh',
  (await tab(binh.id))?.title,
)
check('19: the old tab is closed', !(await tab(muse.id)).pages.some((p) => p.id === second))

// Đã có trong Tabby, đang mở nơi khác (13a, 14).
await call('openTab', muse.id)
await call('activatePage', muse.id, shopPage)
await go(muse.id, `${FB}shop?u=an`)
const updated = await saving('14a', async () => {
  await saveButton().click()
  await dialog('Tài khoản này đã có trong Tabby').waitFor()
  await press(`Cập nhật #${an}`)
})
check('14a: updates that account', updated.id === an && !updated.created)
await go(muse.id, `${FB}shop?u=binh`)
await until(async () => (await saveOf(muse.id, shopPage))?.kind === 'unsaved')
const open = await saving(
  '14a open',
  async () => {
    await saveButton().click()
    const text = await dialog('Tài khoản này đã có trong Tabby').innerText()
    check('14: says the open tabs reload', text.includes(`các tab của #${binh.id} sẽ tải lại`))
    await press(`Cập nhật #${binh.id}`)
  },
  { reloads: [`${FB}groups?u=binh`] },
)
check('14a open: updates that account', open.id === binh.id && !open.created)

// Hai loại cùng trang (6b, 8), trang lạ có vẻ chưa đăng nhập (6a, 7, 11).
await call('createAccountType', { name: 'Muse phim', homeUrl: 'https://muse.ai/' })
await page.reload()
await page.waitForSelector('.open-blank')
await call('openTab', an)
await settled(an)
await openPage(an, 'https://muse.ai/thread/9?u=m9')
await saveButton().click()
await dialog('Lưu thành tài khoản của loại nào?').waitFor()
check(
  '8: both types, each with its icon',
  (await page.locator('dialog option .type-icon').count()) === 2,
)
await saving('8', () => press('Lưu tài khoản'))
await openPage(an, 'https://thu.test/hop-thu')
await saveButton().click()
await press('Lưu tài khoản')
await dialog('Có vẻ chưa đăng nhập').waitFor()
await press('Hủy')
check(
  '11: Cancel makes no type',
  !(await call('listAccountTypes')).some((t) => t.name === 'thu.test'),
)
await saving('11a', async () => {
  await saveButton().click()
  await press('Lưu tài khoản')
  await press('Vẫn lưu')
})
check(
  '7: the new type was made',
  (await call('listAccountTypes')).some((t) => t.name === 'thu.test'),
)

// Gmail và Gemini chung google.com nhưng là hai loại.
await openPage(an, 'https://mail.google.com/mail/?u=g1')
await saving('9 Gmail', () => saveButton().click())
await openPage(an, 'https://gemini.google.com/app')
check(
  '9: Gemini is not Gmail',
  (await saveButton().getAttribute('aria-label')) === 'Lưu tài khoản Gemini',
)
await saving('9 Gemini', () => saveButton().click())

// Tab chính của trình duyệt Facebook đổi người (15a, 19 từ tab chính).
const main = (await tab(an)).pages[0].id
await call('activatePage', an, main)
await go(an, `${FB}me?u=chi`)
await until(async () => (await saveOf(an, main))?.kind === 'unsaved')
check('15a: the main tab offers to save the new person', await saveButton().isVisible())
const chi = await saving(
  '19 main tab',
  async () => {
    await saveButton().click()
    await press('Lưu và mở lại')
  },
  { moved: true, homeReset: FB },
)
check('19 main tab: the old one went home', (await tab(an)).pages[0].url === FB)

// Đóng trình duyệt: chép lần cuối, mở lại vẫn nhớ tab đã lưu (25c, 28).
await call('activateTab', muse.id)
await call('activatePage', muse.id, shopPage)
await go(muse.id, `${FB}shop?u=binh`)
await call('closeTab', muse.id)
await until(async () => !(await tab(muse.id)))
check('28: the account opens on its own afterwards', !(await tab(muse.id)))
await app.close()
await start()
await page.waitForSelector('.open-blank')
await call('openTab', muse.id)
await settled(muse.id)
const again = await openPage(muse.id, `${FB}shop`)
check(
  '28: a reopened browser still knows the saved login',
  await saved(muse.id, again, binh.id),
  JSON.stringify(await saveOf(muse.id, again)),
)
check(
  'no login was lost',
  (await cookies(chi.id)).includes('.facebook.com c_user=chi') &&
    (await cookies(binh.id)).includes('.facebook.com c_user=binh'),
)

// Tắt app khi tab đã lưu và người mới đăng nhập còn đó: mở lại đúng như lúc tắt (25d, 29).
await call('activatePage', muse.id, again)
await go(muse.id, `${FB}shop?u=eva`)
await until(async () => (await saveOf(muse.id, again))?.kind === 'unsaved')
const eva = await saving('24 again', () => saveButton().click())
await call('openTab', chi.id)
await go(chi.id, `${FB}me?u=dao`)
await until(async () => (await saveOf(chi.id, (await active()).page))?.kind === 'unsaved')
await page.waitForTimeout(1500)
await app.close()
await start()
await until(async () => (await active()).browser === chi.id)
await call('focusPage')
await settled(chi.id)
// App mở lại các trình duyệt cũ ở nền, cách nhau 1,5 giây: chờ xong để không tính nhầm là do lần lưu sau.
await until(async () =>
  (await call('listTabs')).tabs.every(
    (t) => t.id < 0 || (t.status !== 'unloaded' && t.pages.every((p) => !p.loading)),
  ),
)
check(
  'startup: pages opened in the background leave the cursor in the page',
  same(await focusedPages(), [`${FB}me?u=dao`]),
  String(await focusedPages()),
)
check(
  '29: another person still brings the Save button',
  await until(async () => (await saveButton().count()) === 1),
)
await call('openTab', eva.id)
await until(async () => (await active()).browser === muse.id)
check(
  '29: the saved tab still belongs to its account, and the account leads to it',
  (await active()).browser === muse.id && (await picker()) === `#${eva.id}`,
  JSON.stringify(await active()),
)
const dao = await (async () => {
  await call('openTab', chi.id)
  await settled(chi.id)
  return saving(
    '19 after a restart',
    async () => {
      await saveButton().click()
      await press('Lưu và mở lại')
    },
    { moved: true, homeReset: FB },
  )
})()
check('29: saved as a new account', dao.created)

await app.close()
site.close()
console.log(failed === 0 ? 'OK' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
