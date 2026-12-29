# Lưu tài khoản ở mọi tab

Chủ dự án bàn từng ô của flow rồi chốt "ok flow" ngày 2026-12-29. Flow là nguồn đúng nhất: `docs/design/luu-tai-khoan/flow.drawio` (ảnh `flow.png`). Số trong ngoặc dưới đây là số ô của flow; sơ đồ cố ý không có 20 đến 22.

**Trạng thái:** chủ dự án duyệt ảnh mẫu và cho làm 2026-12-29 ("Làm đi"), thêm quy tắc "Tất cả mọi nơi có tên riêng của loại tài khoản đều phải có icon đằng trước".

## Nguyên tắc

- A. Xong việc, người dùng vẫn ở trang đang xem, đúng địa chỉ đó.
- B. Không ảnh hưởng tới tab nào khác. Ngoại lệ đã báo chủ dự án: vượt trần RAM thì trình duyệt chạy nền lâu không dùng có thể tạm đóng, như khi mở thêm tài khoản bất kỳ.

## Khác bản 0.68.0

| Ô | Trước | Sau |
|---|---|---|
| 1, 2, 3 | Nút Lưu chỉ ở trình duyệt "Trống" | Ở mọi tab, trừ tab đang dùng chính tài khoản của trình duyệt |
| 4, 5 | Trang đăng nhập Google bị nhận là Gmail | Không hiện nút ở `accounts.google.com` |
| 6, 8, 9 | Nút ghi "Lưu tài khoản"; nhiều loại cùng trang thì app tự chọn | Nút ghi tên loại kèm icon; nhiều loại thì hỏi. Cửa sổ ≤ 1000 px bỏ tên loại |
| 10, 11, 12 | Không kiểm tra đăng nhập | 7 loại có sẵn: chưa đăng nhập thì báo, không lưu. Trang lạ có vẻ chưa: hỏi. Không có dấu hiệu: lưu |
| 13, 14 | Luôn tạo tài khoản mới | Trùng cookie nhận dạng: hỏi cập nhật hay lưu mới; tài khoản cũ đang mở nơi khác thì chỉ có lưu mới |
| 15 đến 19 | Không có | Trùng loại với tài khoản của trình duyệt, hoặc còn tab khác cùng loại: lưu, mở ở trình duyệt riêng mới đúng địa chỉ, chuyển sang đó, đóng tab cũ (tab chính thì về trang chủ). Không chắc cookie là đủ thì cảnh báo trước, Hủy thì chưa lưu gì |
| 24 | Ghi "Đã lưu #18", ô tài khoản vẫn "Trống" | Ô tài khoản đổi theo tab đang xem, nút Lưu ẩn; nút Đăng nhập là của tài khoản đó |

Xét ô 15, 16 **trước** khi lưu, để cảnh báo hiện ra lúc app chưa làm gì.

Tab cùng loại còn lại sau khi chuyển: không làm gì (chủ dự án chốt). App không mở thử trang mới trước khi đóng tab cũ (chủ dự án bỏ đề xuất này).

## Sửa ngày 2026-12-29 (0.73.0)

Sau khi app mở lại được phiên trước (0.70.0) và mỗi tài khoản là một tab (0.71.0), chủ dự án duyệt lại ba ô của flow:

| Ô | Trước | Bây giờ |
|---|---|---|
| 14 | Tài khoản đang mở thì chỉ lưu thành mới được | Cập nhật được: chép cookie một lần rồi tải lại các tab của nó; hộp hỏi báo trước |
| 19 | Mở ở trình duyệt riêng mới | Tab đổi tại chỗ thành của tài khoản vừa lưu, cùng trình duyệt, cùng vị trí. Là tab chính của tài khoản cũ thì tab chính về trang chủ, tab mới đứng ngay cạnh. Cập nhật tài khoản đang mở thì tới tab của nó, không mở thêm |
| 29 | Tắt mở app là mất nút Lưu của người mới đăng nhập và thôi chép cookie | Dựng lại đúng như lúc tắt. Chỉ với "Tiếp tục như lần trước"; mở mới một tài khoản thì người đang đăng nhập là chủ |

Claude viết hết, DeepSeek hết số dư. MCP: `save_browser_account` nhận `update_account_id` cả khi tài khoản đang mở; `move` là đổi tab tại chỗ; không thêm tool.

Trong code: `BlankRecord.own`, `BlankBrowsers.opened(…, resumed)`, `link(…, once)`; `settle` chạy sau khi dựng lại phiên; `TabManager.moveToAccount`.

## Cách làm

- **Liên kết tab với tài khoản đã lưu** (`SavedLink`) hiện chỉ có ở trình duyệt "Trống". Mở rộng cho trình duyệt của tài khoản, lưu ở settings, chép cookie liên tục như cũ, chép lần cuối khi đóng.
- **Đổi người trong trình duyệt của tài khoản** (2b, 23a): so SHA-256 của cookie nhận dạng lúc mở với hiện tại. Loại không có cookie nhận dạng thì không nhận ra; hiện chỉ Facebook có.
- **Đã đăng nhập chưa**: Facebook, Gmail, YouTube dùng `signInState` sẵn có; Gemini, ChatGPT, Claude thêm tên cookie sau khi thử trên trang thật; Muse và trang lạ nhìn trang (nút, ô mật khẩu, địa chỉ `/login`). Chỉ xem tên và hạn cookie, không ghi log giá trị.
- **"Chắc cookie là đủ" (17)**: danh sách loại đã thử trên trang thật; loại khác luôn cảnh báo.
- Main tính một lần rồi trả kết quả cho giao diện (loại, đăng nhập, trùng, có phải chuyển không); lúc lưu main kiểm tra lại, không tin giao diện.

## Ảnh hưởng MCP

- `save_browser_account`: nhận mọi trình duyệt; trả lỗi rõ khi chưa đăng nhập; mặc định dừng và nói lý do, AI gọi lại với `even_if_signed_out`, `update_account_id`, `as_new` hoặc `move`.
- `list_tabs`: `saved_accounts` là tài khoản đã lưu của từng trang, kể cả ở trình duyệt của tài khoản. Tài khoản AI không được thấy thì không lộ ID.
- `MCP_INSTRUCTIONS` và `docs/huong-dan-*-ai.md` sửa theo. Không tool nào trả cookie.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kiểu, IPC, preload, test viết trước; `tabs.ts`, `cookies.ts`, `sign-ins.ts`, `mcp/*`; file lớn (`index.ts`, `App.tsx`, `styles.css`, `i18n`); e2e, ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: liên kết tab với tài khoản. Task 2: kiểm tra và lưu. Task 3: các hộp hỏi. Task 4: nút Lưu |

Chữ ký, props, chữ i18n và test đã có sẵn trong repo; DeepSeek chỉ viết phần thân.

## Task 1: Liên kết tab với tài khoản đã lưu

Sửa `src/main/blank-browsers.ts`. Đọc `src/shared/type-match.ts`, `src/shared/types.ts`. Test `src/main/blank-browsers.test.ts` (đừng sửa test).

Class `BlankBrowsers` hiện chỉ nhớ trình duyệt "Trống" (id âm). Cho nó nhớ thêm trình duyệt của tài khoản (id dương) trong cùng `records`, để `link`, `sync`, `detach`, `locate`, `remember` chạy cho cả hai. Viết thân các hàm đang `throw new Error('not implemented')`, bỏ dấu `_` ở tên tham số:

- `list()`, `get()`, `state()`, `setProxy()`, `usingProxy()`, `dropProxies()`: chỉ trình duyệt "Trống" (id âm). `lastId` chỉ tính id âm.
- `opened(accountId, typeId)`: **đồng bộ** tạo (hoặc cập nhật `uid`, `typeId`, xóa `pages` cũ của) bản ghi id dương, `uid` lấy từ `deps.accountUid`; bản ghi giữ `links` đã lưu từ trước. Đánh dấu đang mở (một `Map` trong bộ nhớ, không lưu xuống settings). Rồi qua `enqueue` đọc cookie nhận dạng của loại đó và nhớ SHA-256 làm "người lúc mở" (null nếu chưa đăng nhập). Tài khoản không có uid thì không làm gì.
- `sync(id)`: ngoài chép `links` như cũ, với trình duyệt tài khoản đang mở thì đọc lại cookie nhận dạng của loại của chính nó. "Người lúc mở" đang null mà giờ có thì nhận làm của mình. Có giá trị khác "người lúc mở" là đổi người. Mất cookie (đăng xuất) không phải đổi người, giữ nguyên trạng thái trước đó. Trạng thái đổi người vừa thay đổi thì gọi `deps.onChanged()` một lần.
- `personChanged(accountId)`: true khi đang mở và đã đổi người.
- `closed(accountId)`: hết đang mở ngay (đồng bộ), mọi link đang `syncing` thôi đồng bộ ngay nhưng vẫn chép lần cuối (như `detach`: chép bằng bản chụp của link); link vẫn được nhớ. Không có bản ghi thì thôi.
- `settle()`: `closed` cho mọi bản ghi id dương đọc từ settings lúc mở app.
- `pageSaves(id, pages)`: trả `{}` nếu không phải trình duyệt "Trống" đang có và cũng không phải trình duyệt tài khoản đang mở. Với từng trang, theo thứ tự:
  1. `isGoogleSignIn(page.url)` → `{ kind: 'none' }`.
  2. Loại khớp: `typesForUrl(types, page.url, record.typeId)` (`src/shared/type-match.ts`).
  3. Trình duyệt tài khoản, và (các loại khớp có `record.typeId`, hoặc `page.home` mà không loại nào khớp): đã đổi người thì `{ kind: 'unsaved', typeIds, own: true }`, không thì `{ kind: 'account', accountId: id }`.
  4. Không phải địa chỉ http/https → `{ kind: 'none' }`.
  5. Có link mà tài khoản còn (`accountUid` khác null) và (có loại khớp thì `typeId` của link nằm trong các loại khớp; không loại nào khớp thì `link.pageId === page.id`) → `{ kind: 'account', accountId: link.accountId }`.
  6. Còn lại `{ kind: 'unsaved', typeIds: <id các loại khớp, đúng thứ tự>, own: false }`.
- `copy()`: kiểm tra đổi người (bỏ link, `onChanged`) chạy cả khi link đã thôi `syncing`; chỉ phần chép cookie mới cần `syncing`. Cookie nhận dạng chỉ tính cookie thuộc `site` của loại.
- Lưu xuống settings: bản ghi id dương chỉ được ghi khi có `links`; không còn gì để ghi thì ghi `null`. `remember` với bản ghi id dương không có link thì cập nhật bộ nhớ, không ghi. `load`/`isRecord` nhận cả id dương (khác 0), dữ liệu cũ vẫn đọc được. Bản ghi id dương ngoài `links` không cần tin `pages` cũ.
- `locate()`: chỉ link đang `syncing`, như cũ.

## Task 2: Kiểm tra và lưu

Sửa `src/main/save-account.ts` (giữ nguyên các interface). Đọc `src/shared/save-steps.ts`, `src/shared/type-match.ts`, `src/shared/cookies.ts`, `src/shared/types.ts`. Test `src/main/save-account.test.ts` (đừng sửa test).

`check(browserId, pageId, target)`, không đổi gì:

1. `deps.page` trả null → ném `NotFoundError` (`src/shared/ipc-contract.ts`). `page.save.kind !== 'unsaved'` → ném `ValidationError('pageId', …)` (`src/shared/validation.ts`).
2. `target` có `typeId`: tìm trong `deps.types()`, không có → `NotFoundError`; `page.save.typeIds` không rỗng mà không chứa `typeId` → `ValidationError('typeId', …)`. `target` là loại mới: dùng `homeUrl` của nó, không có cookie nhận dạng, chưa gọi `createType`.
3. `cookies = await deps.cookies(page.uid)`; `signIn = await deps.signIn(browserId, pageId, homeUrl, cookies)`.
4. `existing`: loại có `identityCookie` khác rỗng và phiên có cookie tên đó, giá trị khác rỗng, thuộc trang của loại (`typeSite`, `belongsToSite`) → tìm trong `deps.accounts(typeId)` tài khoản đầu tiên có cùng giá trị cookie đó, bỏ qua tài khoản có `uid === page.uid` và tài khoản đọc cookie bị lỗi. Trả `{ accountId, open: deps.isOpen(accountId) }`.
5. `move`: phải chuyển khi `page.browserTypeId` bằng `typeId`, hoặc một địa chỉ trong `page.others` khớp loại (`typesForUrl([type], url).length > 0` là chưa đủ: hai loại Google cùng tên miền gốc, nên dùng `typesForUrl(deps.types(), url)` rồi xem có `typeId` không). Phải chuyển thì `deps.cookiesSuffice(homeUrl) ? 'sure' : 'warn'`, không thì `'no'`. Loại mới luôn `'no'`.

`save(browserId, pageId, target, answers)`: các lần gọi `save` chạy lần lượt (hàng đợi promise, lần trước lỗi không làm hỏng lần sau). Mỗi lần: gọi lại `check`; `nextSaveStep(check, answers)` khác `'save'` → ném `ValidationError('answers', <tên bước>)`. Đọc lại `deps.page` để lấy `url` và `proxyId` mới nhất. Tạo loại nếu là loại mới (`deps.createType({ name, homeUrl })`). `answers.account` là số thì dùng tài khoản đó, không thì `deps.createAccount(typeId, page.proxyId)`. `move === 'no'` → `await deps.link(browserId, pageId, typeId, accountId)`, trả `{ accountId, moved: false }`. Phải chuyển → `await deps.mirror(<uid của tài khoản, tìm trong deps.accounts(typeId)>, <cookie của phiên thuộc trang của loại>, site)`, rồi `deps.move(browserId, pageId, accountId, page.url)`, trả `{ accountId, moved: true }`.

## Task 3: Các hộp hỏi

Sửa `src/renderer/src/components/TypeText.tsx`, `src/renderer/src/components/SaveQuestionDialog.tsx`, `src/renderer/src/components/SaveTypeDialog.tsx`. Đọc `.claude/skills/tabby-ui/SKILL.md`, `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/components/TypeIcon.tsx`, `src/shared/save-steps.ts`, `src/shared/account-name.ts`. Test ba file `.test.tsx` cùng tên (đừng sửa test). Không thêm CSS, không sửa i18n: mọi khóa `saveAccount.*` đã có.

- `TypeText`: tách `text` ở mỗi `TYPE_SLOT`; mỗi chỗ là `<span className="type-text"><TypeIcon type={type} />{type.name}</span>`. Phần chữ còn lại giữ nguyên khoảng trắng.
- `SaveQuestionDialog`: một `Dialog` theo `step`. Tiêu đề, nội dung, nút (trái sang phải, nút cuối là `btn btn-primary`, các nút khác `btn`):
  - `signedOut`: `title` = `t('saveAccount.signedOutTitle', { type: type.name })`, `heading` = `TypeText` với cùng khóa; nội dung `signedOut`; nút `common.close` gọi `onCancel`.
  - `askSignIn`: `askSignInTitle`, `askSignIn`; `common.cancel`, `saveAnyway` → `onAnswer({ signIn: true })`.
  - `askExisting`: `existingTitle`; nội dung là `TypeText` với `existingOpen` nếu `check.existing.open`, không thì `existing`; `{{name}}` là `accountShortName(account)`, không có `account` thì `#<id>`; `{{id}}` là id. Nút `common.cancel`, `saveNew` → `{ account: 'new' }`, và nếu không `open` thì thêm `update` → `{ account: id }`.
  - `askMove`: `moveTitle`, `move`; `common.cancel`, `saveMove` → `{ move: true }`.
  - `busy`: khóa mọi nút trả lời (không khóa Hủy), nút chính có `aria-busy`. `failed`: `<p className="field-error" role="alert">` với `saveAccount.failed`.
- `SaveTypeDialog`: `matches` không rỗng thì chỉ liệt kê `typeOptions(matches)` (chọn sẵn loại đầu), nội dung `t('saveAccount.several', { count, host })`, không có "Tạo loại mới" và ô tên. Rỗng thì giữ như cũ.

## Task 4: Nút Lưu

Sửa `src/renderer/src/components/SaveAccount.tsx`. Đọc `.claude/skills/tabby-ui/SKILL.md`, `src/renderer/src/components/SaveQuestionDialog.tsx`, `src/renderer/src/components/SaveTypeDialog.tsx`, `src/renderer/src/components/TypeIcon.tsx`, `src/shared/save-steps.ts`, `src/shared/types.ts`. Test `src/renderer/src/components/SaveAccount.test.tsx` (đừng sửa test).

- `SaveAccount` tìm trang đang xem và `tab.pageSaves[tab.activePageId]`; không phải `unsaved` thì trả null. Phần thân là component con có `key={`${tab.id}:${page.id}`}` để đổi tab là quên hết.
- Nút trong `<div className="save-account">`: `btn btn-primary btn-sm`. Đúng một loại khớp (tìm trong `types`): `title` và `aria-label` là `t('saveAccount.buttonFor', { type: type.name })`, bên trong `<TypeIcon type={type} />` rồi `<span className="save-account-full">` chữ `buttonFor`, trong đó phần tên loại nằm trong `<span className="save-account-type">`; và `<span className="save-account-short">` chữ `saveAccount.button` (CSS chỉ hiện một trong hai theo bề rộng cửa sổ). Còn lại: chữ `saveAccount.button`, không icon. Tách tên loại khỏi câu đã dịch bằng `TYPE_SLOT` của `TypeText.tsx`.
- Bấm: đúng một loại khớp thì `target = { typeId }`, không thì mở `SaveTypeDialog` (`matches` = các loại khớp theo thứ tự `typeIds`, `url` = địa chỉ trang). Có `target` rồi: `check = await window.api.checkSaveAccount(tab.id, page.id, target)`, `answers = {}`, đi tiếp.
- Đi tiếp: `nextSaveStep(check, answers)`; là `'save'` thì `result = await window.api.saveAccountFromPage(tab.id, page.id, target, answers)`, đóng mọi hộp, `onSaved(result)`; không thì hiện `SaveQuestionDialog` của bước đó (thay hộp trước, một lúc chỉ một hộp). `onAnswer` gộp vào `answers` rồi đi tiếp. Hủy thì quên `check`, `answers`, đóng hộp.
- Lỗi: đang có `SaveTypeDialog` thì ném lại để hộp tự báo; đang có `SaveQuestionDialog` thì `failed`, hộp vẫn mở để thử lại; không có hộp nào thì `<span role="alert" className="save-account-error">` với `saveAccount.failed`, mất ở lần bấm sau.
- Đang kiểm tra hoặc lưu: nút `disabled`, `aria-busy`.
- `onPopupChange(true)` khi có hộp nào mở, `(false)` khi hết hộp hoặc component mất (dùng ref cho callback, effect chỉ phụ thuộc việc có hộp hay không để không nháy giữa hai hộp).

## Task 5: Icon đứng trước tên loại ở thông báo

Sửa `src/renderer/src/components/TypeName.tsx`, `src/renderer/src/alert-text.ts`, `src/renderer/src/activity-text.ts`, `src/renderer/src/components/AlertGroup.tsx`, `src/renderer/src/components/NotificationPanel.tsx`. Đọc `src/renderer/src/components/TypeIcon.tsx`. Test: `TypeName.test.tsx`, `AlertGroup.test.tsx`, `NotificationPanel.test.tsx`, `src/renderer/src/activity-text.test.ts` (đừng sửa test).

- `TypeName`: tìm loại trong `TypesContext` theo tên; `<span className="type-text"><TypeIcon type={type ?? { name, icon: null, autoIcon: null }} />{name}</span>`.
- `Sentence`: mỗi đoạn là `<strong>` nếu `bold`, không thì `<span>`; bên trong là `<TypeName>` nếu `part.type`, không thì chữ.
- `alertSentence`: với `signedOut` có `typeName`, tên loại là đoạn riêng `{ text: typeName, bold: true, type: true }`, tiếp theo ` #5 (An)` (có khoảng trắng đầu) là đoạn đậm khác.
- `activitySentence`: ở `createManyOfType` tên loại là đoạn riêng `{ text, bold: false, type: true }`, dùng một ký tự đánh dấu như `ACTOR_MARK`. `matchesActivity` vẫn tìm được theo tên loại.
- `AlertGroup`, `NotificationPanel`: dùng `<Sentence parts={…} />` thay cho đoạn `map` cũ.

## Task 6: Icon đứng trước tên loại ở Thùng rác

Sửa `src/renderer/src/components/TrashDialog.tsx`. Đọc `src/renderer/src/components/TypeText.tsx`, `src/renderer/src/components/TypeIcon.tsx`, `src/shared/types.ts`. Test `src/renderer/src/components/TrashDialog.test.tsx` (đừng sửa test).

Mỗi `Item` có thêm `type`: icon để vẽ. Dòng loại: chính loại đó trong `trash.types`; ô tên là `<TypeText text={TYPE_SLOT} type={item.type} />`. Dòng tài khoản: loại đã xóa cùng `typeId` trong `trash.types`, không có thì loại cùng `typeId` trong `useContext(TypesContext)` (`./TypeName`), không có nữa thì `{ name: account.typeName, icon: null, autoIcon: null }`; ô loại là `<TypeText text={typeDeleted ? t('trash.typeAlsoDeleted', { name: TYPE_SLOT }) : TYPE_SLOT} type={…} />`. `kindLabel` dạng chữ vẫn giữ để sắp xếp.

## Kiểm tra

E2E trên app thật với trang giả nhiều tên miền: đi hết các nhánh của flow, và ở mỗi nhánh so địa chỉ đang xem (A) và danh sách, địa chỉ, cookie của mọi tab khác (B) trước và sau. Ảnh trước và sau ở 1280 và 900, ba theme, tiếng Việt và tiếng Anh.

Kịch bản: `scripts/e2e/luu-tai-khoan-moi-tab.mjs` (các nhánh), `scripts/e2e/luu-tai-khoan-shots.mjs` (ảnh, kiểm tra bố cục), trang giả ở `scripts/e2e/fake-sites.mjs`.

## Kết quả

Đã làm đủ flow. DeepSeek hết số dư giữa chừng (lỗi 402), phần còn lại Claude viết:

| Task | Kết quả | Token |
|---|---|---|
| 1 | Hỏng, Claude viết | 157920 |
| 2 | DeepSeek viết | 24549 |
| 3 | DeepSeek viết | 25247 |
| 4 | DeepSeek viết | 57373 |
| 5 | DeepSeek viết | 22794 |
| 6 | Dở dang rồi hết số dư, Claude sửa nốt | 54082 |

Ảnh trước và sau: `docs/screenshots/luu-tai-khoan-moi-tab/`.

Còn lại, vì cloud không vào được trang thật: `docs/to-do.md`.
