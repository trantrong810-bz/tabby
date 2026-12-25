import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../../shared/ipc-contract'
import type { ProxyImportPreview, ProxyServer, TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeAccount, makeProxy, makeTab } from '../test-accounts'
import { ProxiesScreen } from './ProxiesScreen'

const proxies: ProxyServer[] = [
  makeProxy(1, {
    name: 'VN-01',
    host: 'vn1.proxy.test',
    port: 8080,
    username: 'u1',
    hasPassword: true,
    status: 'ok',
    exitIp: '203.0.113.4',
    latencyMs: 85,
    accountCount: 2,
  }),
  makeProxy(2, { name: 'JP-01', protocol: 'socks5', status: 'bad', accountCount: 0 }),
]
const accounts = [
  makeAccount(5, { nickname: 'Shop 5', username: 'shop5@x.vn', proxyId: 1 }),
  makeAccount(7, { nickname: 'Shop 7', username: 'shop7@x.vn', proxyId: 1 }),
  makeAccount(8, { nickname: 'Khác' }),
]

async function setup(
  opts: {
    api?: Partial<AppApi>
    initialSelectId?: number | null
    blanks?: TabState[]
    pinEnabled?: boolean
  } = {},
) {
  window.api = createMockApi(opts.api)
  const i18n = await initI18n()
  const props = { onShowAccounts: vi.fn(), onAccountsChanged: vi.fn(), onClose: vi.fn() }
  render(
    <I18nextProvider i18n={i18n}>
      <ProxiesScreen
        proxies={proxies}
        accounts={accounts}
        initialSelectId={opts.initialSelectId ?? null}
        blanks={opts.blanks}
        pinEnabled={opts.pinEnabled ?? true}
        {...props}
      />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

const row = (name: string) => screen.getByRole('cell', { name }).closest('tr')!

describe('ProxiesScreen', () => {
  it('lists proxies with an ID column, status, outgoing IP and latency', async () => {
    await setup()
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers.slice(0, 3)).toEqual(['ID', 'Tên', 'Giao thức'])
    const vn = within(row('VN-01'))
    expect(vn.getByText('#1')).toBeTruthy()
    expect(vn.getByText('vn1.proxy.test:8080')).toBeTruthy()
    expect(vn.getByText('Hoạt động')).toBeTruthy()
    expect(vn.getByText('203.0.113.4')).toBeTruthy()
    expect(vn.getByText('85 ms')).toBeTruthy()
    expect(within(row('JP-01')).getByText('Không kết nối được')).toBeTruthy()
    expect(within(row('JP-01')).getByText('SOCKS5')).toBeTruthy()
    expect(vn.getByText('VN-01').previousElementSibling!.className).toBe('proxy-dot ok')
  })

  it('the account count links back to the account manager filtered by that proxy', async () => {
    const { user, onShowAccounts } = await setup()
    await user.click(within(row('VN-01')).getByRole('button', { name: '2' }))
    expect(onShowAccounts).toHaveBeenCalledWith(1)
  })

  it('comes from an account with its proxy row selected, without a dialog', async () => {
    await setup({ initialSelectId: 2 })
    expect(row('JP-01').getAttribute('aria-selected')).toBe('true')
    expect(row('VN-01').getAttribute('aria-selected')).toBe('false')
    expect(document.activeElement).toBe(screen.getByRole('grid'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a double click edits that cell only; Enter on a row does nothing', async () => {
    const updateProxy = vi.fn().mockResolvedValue(proxies[0])
    const { user } = await setup({ api: { updateProxy } })
    await user.dblClick(screen.getByText('VN-01'))
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Tên: VN-01' })
    await user.clear(box)
    await user.type(box, 'VN-09{Enter}')
    expect(updateProxy).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'VN-09' }))
    // Ô chỉ xem (trạng thái, IP…): nhấp đúp không làm gì.
    await user.dblClick(screen.getByText('203.0.113.4'))
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('names the empty browsers using a proxy before deleting it', async () => {
    const blank = (id: number, slot: number, proxyId: number | null) =>
      makeTab(id, { slot, blank: { typeId: 1, saved: {}, proxyId } })
    const { user } = await setup({ blanks: [blank(-1, 4, 2), blank(-2, 5, null)] })
    await user.click(screen.getByText('JP-01'))
    await user.keyboard('{Delete}')
    const dialog = screen.getByRole('dialog', { name: 'Xóa proxy “JP-01”?' })
    expect(within(dialog).getByText('Chưa có tài khoản nào dùng proxy này.')).toBeTruthy()
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Trình duyệt số 4'])
    expect(within(dialog).getByText(/tất cả chuyển về “Không dùng proxy”/)).toBeTruthy()
  })

  const openEdit = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('VN-01') })
    await user.click(screen.getByRole('menuitem', { name: 'Sửa' }))
  }

  it('opens the edit dialog only from the right-click menu', async () => {
    const { user } = await setup()
    await openEdit(user)
    const dialog = screen.getByRole('dialog', { name: 'Sửa proxy “VN-01”' })
    expect(within(dialog).getByLabelText<HTMLInputElement>('Host').value).toBe('vn1.proxy.test')
    expect(within(dialog).getByLabelText<HTMLTextAreaElement>(/Ghi chú/).rows).toBe(4)
    // Mật khẩu đã lưu chỉ sang giao diện khi bấm nút mắt.
    const password = within(dialog).getByLabelText<HTMLInputElement>(/^Mật khẩu/)
    expect(password.type).toBe('password')
    expect(password.value).toBe('••••••••')
    expect(window.api.revealProxyPassword).not.toHaveBeenCalled()
    vi.mocked(window.api.revealProxyPassword).mockResolvedValue('bí mật')
    await user.click(within(dialog).getByRole('button', { name: 'Hiện mật khẩu' }))
    await waitFor(() => expect(password.value).toBe('bí mật'))
    expect(window.api.revealProxyPassword).toHaveBeenCalledWith(1)
  })

  it('clearing the password field removes the saved proxy password', async () => {
    const updateProxy = vi.fn().mockResolvedValue(proxies[0])
    const { user } = await setup({ api: { updateProxy } })
    await openEdit(user)
    const dialog = screen.getByRole('dialog', { name: 'Sửa proxy “VN-01”' })
    await user.clear(within(dialog).getByLabelText(/^Mật khẩu/))
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(updateProxy).toHaveBeenCalledWith(1, expect.objectContaining({ password: null }))
  })

  it('saves an edit without sending a password when the field is left empty', async () => {
    const updateProxy = vi.fn().mockResolvedValue(proxies[0])
    const { user } = await setup({ api: { updateProxy } })
    await openEdit(user)
    const dialog = screen.getByRole('dialog', { name: 'Sửa proxy “VN-01”' })
    await user.clear(within(dialog).getByLabelText(/^Tên \(/))
    await user.type(within(dialog).getByLabelText(/^Tên \(/), 'VN-02')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(updateProxy).toHaveBeenCalledWith(1, {
      name: 'VN-02',
      protocol: 'http',
      host: 'vn1.proxy.test',
      port: 8080,
      username: 'u1',
      notes: '',
      expiresOn: null,
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('status').textContent).toBe('Đã lưu proxy “VN-01”.')
  })

  it('adds a proxy, shows field errors and the check result', async () => {
    const createProxy = vi.fn().mockResolvedValue(makeProxy(3, { name: 'new.test:3128' }))
    const testProxy = vi
      .fn()
      .mockResolvedValue({ ok: true, exitIp: '198.51.100.7', latencyMs: 120, error: null })
    const { user } = await setup({ api: { createProxy, testProxy } })
    await user.click(screen.getByRole('button', { name: 'Thêm proxy' }))
    const dialog = screen.getByRole('dialog', { name: 'Thêm proxy' })
    await user.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    // Báo mọi ô sai cùng lúc (rà soát giao diện đợt 3, mục 18): Host và Cổng.
    const alerts = within(dialog)
      .getAllByRole('alert')
      .map((a) => a.textContent)
    expect(alerts.some((a) => /tên máy hoặc địa chỉ IP/.test(a ?? ''))).toBe(true)
    expect(alerts.some((a) => /Cổng/.test(a ?? ''))).toBe(true)
    expect(createProxy).not.toHaveBeenCalled()
    await user.type(within(dialog).getByLabelText('Host'), 'new.test')
    await user.type(within(dialog).getByLabelText('Cổng'), '99999')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    expect(within(dialog).getByRole('alert').textContent).toBe('Cổng là số từ 1 đến 65535.')
    await user.clear(within(dialog).getByLabelText('Cổng'))
    await user.type(within(dialog).getByLabelText('Cổng'), '3128')
    await user.click(within(dialog).getByRole('button', { name: 'Kiểm tra' }))
    expect(testProxy).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'new.test', port: 3128, password: null }),
      null,
    )
    expect((await within(dialog).findByRole('status')).textContent).toBe(
      'Kết nối được. IP ra ngoài 198.51.100.7, độ trễ 120 ms.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    expect(createProxy).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'new.test:3128', host: 'new.test', port: 3128 }),
    )
  })

  it('explains a duplicate address from main under the host field', async () => {
    const createProxy = vi
      .fn()
      .mockRejectedValue(
        new Error(
          "Error invoking remote method 'proxies:create': ValidationError: host: a proxy with the same address and username already exists",
        ),
      )
    const { user } = await setup({ api: { createProxy } })
    await user.click(screen.getByRole('button', { name: 'Thêm proxy' }))
    const dialog = screen.getByRole('dialog', { name: 'Thêm proxy' })
    await user.type(within(dialog).getByLabelText('Host'), 'vn1.proxy.test')
    await user.type(within(dialog).getByLabelText('Cổng'), '8080')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/Đã có proxy/)
  })

  it('warns and lists the accounts, one per line, before deleting a used proxy', async () => {
    const removeProxies = vi.fn().mockResolvedValue(1)
    const { user, onAccountsChanged } = await setup({ api: { removeProxies } })
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('VN-01') })
    await user.click(screen.getByRole('menuitem', { name: 'Xóa' }))
    const dialog = screen.getByRole('dialog', { name: 'Xóa proxy “VN-01”?' })
    expect(within(dialog).getByText('Có 2 tài khoản đang dùng proxy này:')).toBeTruthy()
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['#5 (Shop 5) - shop5@x.vn', '#7 (Shop 7) - shop7@x.vn'])
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }))
    expect(removeProxies).toHaveBeenCalledWith([1])
    await waitFor(() => expect(onAccountsChanged).toHaveBeenCalled())
  })

  it('edits a cell in place, keeping the password and the other values', async () => {
    const updateProxy = vi.fn().mockResolvedValue(proxies[0])
    const { user } = await setup({ api: { updateProxy } })
    await user.click(screen.getByText('#1'))
    await user.keyboard('{F2}')
    await user.keyboard('{Tab}')
    // Giao thức: danh sách chọn; Tab sang Địa chỉ.
    expect(screen.getByRole('combobox', { name: 'Giao thức: VN-01' })).toBeTruthy()
    await user.keyboard('{Tab}')
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Địa chỉ: VN-01' })
    expect(box.value).toBe('vn1.proxy.test:8080')
    await user.clear(box)
    await user.type(box, 'vn2.proxy.test{Enter}')
    expect(screen.getByRole('alert').textContent).toMatch(/host:cổng/)
    expect(updateProxy).not.toHaveBeenCalled()
    await user.type(box, ':3128{Enter}')
    expect(updateProxy).toHaveBeenCalledWith(1, {
      name: 'VN-01',
      protocol: 'http',
      host: 'vn2.proxy.test',
      port: 3128,
      username: 'u1',
      notes: '',
    })
  })

  it('right-click acts on every selected proxy; Delete asks first', async () => {
    const checkProxies = vi.fn().mockResolvedValue(proxies)
    const { user } = await setup({ api: { checkProxies } })
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('VN-01') })
    await user.click(screen.getByRole('menuitem', { name: 'Kiểm tra 2 proxy' }))
    expect(checkProxies).toHaveBeenCalledWith([1, 2])
    await user.keyboard('{Delete}')
    expect(screen.getByRole('dialog', { name: 'Xóa 2 proxy?' })).toBeTruthy()
  })

  it('checks every proxy and reports the ones that are down', async () => {
    const checkProxies = vi.fn().mockResolvedValue(proxies)
    const { user } = await setup({ api: { checkProxies } })
    await user.click(screen.getByRole('button', { name: 'Kiểm tra tất cả' }))
    expect(checkProxies).toHaveBeenCalledWith([1, 2])
    expect((await screen.findByRole('alert')).textContent).toBe('1/2 proxy không kết nối được.')
  })

  it('filters by name, address or IP', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc proxy' }), '203.0.113')
    expect(screen.queryByRole('cell', { name: 'JP-01' })).toBeNull()
    expect(screen.getByRole('cell', { name: 'VN-01' })).toBeTruthy()
  })

  it('groups paste, import and export under one "Nhập/Xuất" menu', async () => {
    const { user } = await setup()
    expect(screen.queryByRole('button', { name: 'Dán nhiều dòng' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Dán nhiều dòng',
      'Nhập file',
      'Xuất file',
    ])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('imports pasted lines, asking about each duplicate, then shows a summary', async () => {
    const preview: ProxyImportPreview = {
      token: '00000000-0000-0000-0000-000000000000',
      rows: [
        { line: 1, text: 'http://new.test:1', status: 'new' },
        {
          line: 2,
          text: 'http://u1:***@vn1.proxy.test:8080',
          status: 'duplicate',
          existing: { id: 1, name: 'VN-01' },
        },
        {
          line: 3,
          text: 'http://u1:***@vn1.proxy.test:8080',
          status: 'duplicate',
          existing: { id: null, name: 'VN-01' },
        },
        { line: 4, text: 'rác', status: 'invalid', error: 'bad' },
      ],
    }
    const previewProxyImport = vi.fn().mockResolvedValue(preview)
    const commitProxyImport = vi
      .fn()
      .mockResolvedValue({ added: 1, overwritten: 1, skipped: 1, invalid: 1 })
    const { user } = await setup({ api: { previewProxyImport, commitProxyImport } })
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Dán nhiều dòng' }))
    const paste = screen.getByRole('dialog', { name: 'Dán nhiều proxy' })
    await user.type(within(paste).getByLabelText('Mỗi dòng một proxy'), 'abc')
    await user.click(within(paste).getByRole('button', { name: 'Nhập' }))
    expect(previewProxyImport).toHaveBeenCalledWith('abc')
    const dup1 = await screen.findByRole('dialog', { name: 'Proxy đã có (1/2)' })
    expect(within(dup1).getByText('http://u1:***@vn1.proxy.test:8080')).toBeTruthy()
    await user.click(within(dup1).getByRole('button', { name: 'Ghi đè' }))
    const dup2 = await screen.findByRole('dialog', { name: 'Proxy đã có (2/2)' })
    expect(within(dup2).getByText('VN-01 (dòng trước trong lượt nhập này)')).toBeTruthy()
    await user.click(within(dup2).getByRole('button', { name: 'Bỏ qua tất cả' }))
    expect(commitProxyImport).toHaveBeenCalledWith(preview.token, { 2: 'overwrite', 3: 'skip' })
    const summary = await screen.findByRole('dialog', { name: 'Kết quả nhập proxy' })
    expect(within(summary).getByText('Đã thêm: 1')).toBeTruthy()
    expect(within(summary).getByText('Dòng sai định dạng: 1')).toBeTruthy()
    expect(within(summary).getByText('rác')).toBeTruthy()
  })

  it('"Ghi đè tất cả" answers every remaining duplicate at once', async () => {
    const preview: ProxyImportPreview = {
      token: '00000000-0000-0000-0000-000000000001',
      rows: [2, 3, 4].map((line) => ({
        line,
        text: `h:${line}`,
        status: 'duplicate' as const,
        existing: { id: 1, name: 'VN-01' },
      })),
    }
    const previewProxyImportFile = vi.fn().mockResolvedValue(preview)
    const commitProxyImport = vi
      .fn()
      .mockResolvedValue({ added: 0, overwritten: 3, skipped: 0, invalid: 0 })
    const { user } = await setup({ api: { previewProxyImportFile, commitProxyImport } })
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Nhập file' }))
    const dup = await screen.findByRole('dialog', { name: 'Proxy đã có (1/3)' })
    await user.click(within(dup).getByRole('button', { name: 'Ghi đè tất cả' }))
    expect(commitProxyImport).toHaveBeenCalledWith(preview.token, {
      2: 'overwrite',
      3: 'overwrite',
      4: 'overwrite',
    })
  })

  it('closes the import quietly when the file picker is canceled', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Nhập file' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('asks for the PIN before exporting and handles a wrong PIN', async () => {
    const exportProxiesFile = vi
      .fn()
      .mockResolvedValueOnce({ status: 'wrongPin', retryAfterMs: 0 })
      .mockResolvedValueOnce({ status: 'saved', count: 2 })
    const { user } = await setup({ api: { exportProxiesFile } })
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Xuất file' }))
    const dialog = screen.getByRole('dialog', { name: 'Xuất danh sách proxy' })
    expect(within(dialog).getByText(/mật khẩu proxy ở dạng chữ thường/)).toBeTruthy()
    await user.keyboard('111111')
    expect(exportProxiesFile).toHaveBeenCalledWith('111111')
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Mã PIN không đúng.')
    await user.keyboard('222222')
    expect(exportProxiesFile).toHaveBeenLastCalledWith('222222')
    expect((await screen.findByRole('status')).textContent).toBe('Đã xuất 2 proxy.')
  })

  it('without a PIN only asks to confirm before exporting', async () => {
    const exportProxiesFile = vi.fn().mockResolvedValue({ status: 'saved', count: 2 })
    const { user } = await setup({ api: { exportProxiesFile }, pinEnabled: false })
    await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Xuất file' }))
    const dialog = screen.getByRole('dialog', { name: 'Xuất danh sách proxy' })
    expect(within(dialog).getByText(/mật khẩu proxy ở dạng chữ thường/)).toBeTruthy()
    expect(within(dialog).queryByLabelText(/Mã PIN/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Chọn nơi lưu' }))
    expect(exportProxiesFile).toHaveBeenCalledWith(null)
    expect((await screen.findByRole('status')).textContent).toBe('Đã xuất 2 proxy.')
  })
})
