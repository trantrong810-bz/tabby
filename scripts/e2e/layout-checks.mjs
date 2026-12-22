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

  // 5. Tên loại không bị cắt khi hàng không được rê chuột (nút +/⋯ đang ẩn) mà vẫn còn chỗ.
  for (const row of document.querySelectorAll('.type-row')) {
    if (!visible(row) || row.matches(':hover, :focus-within')) continue
    const label = row.querySelector('.type-name')
    const count = row.querySelector('.type-count')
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
    '.form-actions, .dialog-footer, .toolbar-actions, .selection-bar',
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
  return problems
}

/** Chạy mọi kiểm tra trong `page`; trả về danh sách lỗi (rỗng là đạt). */
export async function checkLayout(page, limits = LIMITS) {
  return page.evaluate(collect, limits)
}
