// Kiểm tra bố cục tự động cho các lần rà soát giao diện (rà soát giao diện đợt 3, "làm sao để không lặp lỗi").
// Chạy trong trang renderer (page.evaluate). Trả về danh sách lỗi dạng chữ; rỗng là đạt.
// Bắt các lỗi đã gặp: thanh địa chỉ bị bóp (đợt 3 mục 15), nút đè lên nhau trên thanh công cụ, chữ tràn
// khỏi khung, trang cuộn ngang, tab trang co lại khi còn chỗ (mục 17), thanh cuộn thanh bên chạy đè
// phần đầu (mục 13), tên loại bị cắt dù bên phải còn trống (mục 7).

/** Ngưỡng tối thiểu (px). */
export const LIMITS = { addressBar: 200, pageTab: 110 }

/* global window, document, getComputedStyle */
function collect(limits) {
  const problems = []
  const visible = (el) => {
    if (!el) return false
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const name = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : ''
    const text = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`
  }
  const overlap = (a, b) => {
    const r1 = a.getBoundingClientRect()
    const r2 = b.getBoundingClientRect()
    const x = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left)
    const y = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top)
    return x > 1 && y > 1
  }

  // 1. Cả cửa sổ không được cuộn ngang.
  if (document.documentElement.scrollWidth > window.innerWidth + 1) {
    problems.push(
      `cửa sổ cuộn ngang: ${document.documentElement.scrollWidth} > ${window.innerWidth}`,
    )
  }

  // 1b. Cả cửa sổ không có thanh cuộn (phần tử nổi quá lớn, vd bảng lọc ở 900×600, 2026-12-23).
  const root = document.documentElement
  if (root.scrollHeight > root.clientHeight + 1 || root.clientHeight < window.innerHeight) {
    problems.push(`cả cửa sổ có thanh cuộn: ${root.scrollHeight} > ${root.clientHeight}`)
  }

  // 2. Thanh địa chỉ đủ rộng; các phần tử trên thanh công cụ không đè nhau.
  const address = document.querySelector('.address-bar')
  if (visible(address)) {
    const w = address.getBoundingClientRect().width
    if (w < limits.addressBar) problems.push(`thanh địa chỉ chỉ rộng ${Math.round(w)}px`)
    const toolbar = address.parentElement
    const kids = [...toolbar.children].filter(visible)
    for (let i = 0; i < kids.length; i++)
      for (let j = i + 1; j < kids.length; j++)
        if (overlap(kids[i], kids[j]))
          problems.push(`thanh công cụ: ${name(kids[i])} đè lên ${name(kids[j])}`)
    if (toolbar.scrollWidth > toolbar.clientWidth + 1) problems.push('thanh công cụ bị tràn ngang')
    for (const svg of toolbar.querySelectorAll('button > svg'))
      if (visible(svg) && svg.getBoundingClientRect().width < 12)
        problems.push(`thanh công cụ: icon của ${name(svg.parentElement)} bị bóp`)
  }

  // 3. Tab trang không co lại quá hẹp.
  for (const tab of document.querySelectorAll('.page-tab')) {
    const w = tab.getBoundingClientRect().width
    if (visible(tab) && w < limits.pageTab) problems.push(`tab trang chỉ rộng ${Math.round(w)}px`)
  }

  // 4. Thanh bên: vùng cuộn bắt đầu dưới phần đầu (ô tìm), không chạy đè lên nó.
  const top = document.querySelector('.sidebar-top')
  const scroll = document.querySelector('.sidebar-scroll')
  if (visible(top) && visible(scroll)) {
    if (scroll.getBoundingClientRect().top < top.getBoundingClientRect().bottom - 1)
      problems.push('vùng cuộn thanh bên chạy đè lên phần đầu')
  }

  // 5. Tên loại ở hộp Loại tài khoản không bị cắt khi vẫn còn chỗ.
  for (const row of document.querySelectorAll('.type-manager-row')) {
    if (!visible(row)) continue
    const label = row.querySelector('.type-manager-name')
    const count = row.querySelector('.type-manager-count')
    if (!label || label.scrollWidth <= label.clientWidth + 1) continue
    const free =
      row.getBoundingClientRect().right -
      (count ? count.getBoundingClientRect().right : label.getBoundingClientRect().right)
    if (free > 24) problems.push(`tên loại bị cắt dù còn ${Math.round(free)}px: ${name(label)}`)
  }

  // 6. Chữ trong nút/nhãn tràn ra ngoài khung mà không có dấu "…" (bị cắt cụt hoặc chờm ra ngoài).
  for (const el of document.querySelectorAll('button, label, .btn, th, .field-label')) {
    if (!visible(el) || el.closest('[hidden], .sr-only')) continue
    const s = getComputedStyle(el)
    if (
      s.overflow === 'visible' &&
      el.scrollWidth > el.clientWidth + 2 &&
      s.whiteSpace === 'nowrap'
    ) {
      problems.push(`chữ chờm ra ngoài: ${name(el)}`)
    }
  }

  // 7. Ô nhập/chọn trong form có chữ đậm (lỗi kế thừa font-weight của .form label, đợt 3 mục 3).
  for (const el of document.querySelectorAll('.dialog input, .dialog select, .dialog textarea')) {
    if (!visible(el) || ['checkbox', 'radio', 'color'].includes(el.type)) continue
    if (Number(getComputedStyle(el).fontWeight) >= 600) problems.push(`ô nhập chữ đậm: ${name(el)}`)
  }

  // 8. Nút trong hộp thoại/màn chính không đè lên nhau (cùng cha).
  for (const group of document.querySelectorAll(
    '.form-actions, .dialog-footer, .toolbar-actions, .selection-bar, .table-status-bar',
  )) {
    const kids = [...group.children].filter(visible)
    for (let i = 0; i < kids.length; i++)
      for (let j = i + 1; j < kids.length; j++)
        if (overlap(kids[i], kids[j])) problems.push(`${name(kids[i])} đè lên ${name(kids[j])}`)
  }
  // 9. Hộp thoại: header, body, footer cách nhau tối đa 12px (mọi hộp thoại đang cách 8px). CSS của màn bên dưới lọt vào (ví dụ
  //    `.security-screen form` cho hộp đổi PIN lề 24px, đợt 3 mục 19) sẽ tạo khoảng trống lạ.
  for (const dialog of document.querySelectorAll('dialog[open]')) {
    const parts = [
      ...dialog.querySelectorAll('.dialog-header, .dialog-body, .dialog-footer'),
    ].filter(visible)
    for (let i = 1; i < parts.length; i++) {
      const gap = parts[i].getBoundingClientRect().top - parts[i - 1].getBoundingClientRect().bottom
      if (Math.abs(gap) > 12)
        problems.push(`hộp thoại: khoảng trống ${Math.round(gap)}px trước ${name(parts[i])}`)
    }
  }
  // 10. Menu đang mở nằm trên cùng: điểm giữa mỗi mục phải thuộc về menu (không bị hàng khác đè, đợt 3).
  for (const menu of document.querySelectorAll('[role="menu"]')) {
    if (!visible(menu)) continue
    for (const item of menu.querySelectorAll('[role^="menuitem"]')) {
      const r = item.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (hit && !menu.contains(hit))
        problems.push(`menu bị đè: ${name(item)} nằm dưới ${name(hit)}`)
    }
  }
  // 11. Menu, bảng lọc đang mở nằm trọn trong cửa sổ và không bị vùng cuộn cắt (đợt 4, mục 1–2).
  for (const el of document.querySelectorAll('[role="menu"], .filter-panel, .cell-error')) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect()
    if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight)
      problems.push(`nổi ra ngoài cửa sổ: ${name(el)}`)
    for (const [x, y] of [
      [r.left + 3, r.top + r.height / 2],
      [r.right - 3, r.top + r.height / 2],
      [r.left + r.width / 2, r.bottom - 3],
    ]) {
      const hit = document.elementFromPoint(x, y)
      if (hit && !el.contains(hit)) {
        problems.push(`bị cắt hoặc bị đè: ${name(el)} dưới ${name(hit)}`)
        break
      }
    }
  }
  // 12. Ô sai phải có viền đỏ (đợt 4, mục 10): viền đỏ nhiều hơn xanh lá và xanh dương.
  for (const el of document.querySelectorAll(':is(input, select, textarea)[aria-invalid="true"]')) {
    if (!visible(el)) continue
    const [r, g, b] = (getComputedStyle(el).borderTopColor.match(/[\d.]+/g) ?? []).map(Number)
    if (!(r > g + 40 && r > b + 40)) problems.push(`ô sai không có viền đỏ: ${name(el)}`)
  }
  // 13. Chữ không dính viền: ô nhiều dòng có lề trong, câu lỗi cách ô phía trên (đợt 4, mục 15).
  for (const el of document.querySelectorAll('textarea')) {
    if (visible(el) && parseFloat(getComputedStyle(el).paddingTop) < 4)
      problems.push(`chữ dính viền trên: ${name(el)}`)
  }
  for (const el of document.querySelectorAll('.field-error, .metrics-note')) {
    const prev = el.previousElementSibling
    if (!visible(el) || !visible(prev)) continue
    const gap = el.getBoundingClientRect().top - prev.getBoundingClientRect().bottom
    if (gap >= 0 && gap < 3) problems.push(`chữ dính phần trên (${Math.round(gap)}px): ${name(el)}`)
  }
  // 14. Hộp đổi PIN: 6 ô nằm giữa hộp (đợt 4, mục 11).
  for (const pin of document.querySelectorAll('dialog[open] .pin-input')) {
    if (!visible(pin)) continue
    const boxes = [...pin.children].map((c) => c.getBoundingClientRect())
    const d = pin.closest('dialog').getBoundingClientRect()
    const off = (boxes[0].left + boxes.at(-1).right) / 2 - (d.left + d.right) / 2
    if (Math.abs(off) > 3) problems.push(`ô PIN lệch giữa hộp ${Math.round(off)}px`)
  }
  // 15. Mục menu căn trái, không viền từng nút (đợt 4, mục 12).
  for (const el of document.querySelectorAll('.menu-item')) {
    if (!visible(el)) continue
    const s = getComputedStyle(el)
    if (s.justifyContent === 'center' || parseFloat(s.borderTopWidth) > 0)
      problems.push(`mục menu trông như nút: ${name(el)}`)
  }
  // 16. Màn chào nằm trọn trong vùng chính, không phải cuộn (gộp màn chào vào màn trống).
  const intro = document.querySelector('.main-intro')
  if (visible(intro)) {
    const r = intro.getBoundingClientRect()
    const m = intro.closest('main').getBoundingClientRect()
    if (
      r.top < m.top - 1 ||
      r.bottom > m.bottom + 1 ||
      r.left < m.left - 1 ||
      r.right > m.right + 1
    )
      problems.push(`màn chào tràn vùng chính (${Math.round(r.height)}/${Math.round(m.height)}px)`)
  }
  return problems
}

/** Chạy mọi kiểm tra trong `page`; trả về danh sách lỗi (rỗng là đạt). */
export async function checkLayout(page, limits = LIMITS) {
  return page.evaluate(collect, limits)
}
