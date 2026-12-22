# Bắt buộc dùng DeepSeek: chốt kiểm tra trong repo

Yêu cầu của chủ dự án (2026-12-22): các đợt từ 2026-12-21 đã bỏ qua phần chia việc trong `docs/chien-luoc-ai.md`. Quy tắc phải nằm trong repo và trong từng commit, để phiên sau tự đọc lại, không dựa vào bộ nhớ của AI.

**Mục tiêu:** commit có code giao được cho DeepSeek mà không ghi dòng `DeepSeek:` hợp lệ thì bị chặn lúc commit và làm CI đỏ.

**Cách làm:** `deepseek-trailer.mjs` là logic thuần, `deepseek-check.mjs` đọc git rồi gọi logic đó. Chạy bằng Node trần, không cần `npm ci`.

| Phần | Ai làm |
|---|---|
| Kế hoạch, test, `CLAUDE.md`, tài liệu, danh sách file cấm và dòng in ra của `ds-task.mjs`, hook, CI | Claude |
| Task 1, Task 2 | DeepSeek |

## Dòng `DeepSeek:` trong commit

- Đã dùng: `DeepSeek: docs/plans/<đợt>.md task <N>, <số> tokens` (`ds-task.mjs` in sẵn dòng này).
- Không dùng: `DeepSeek: skip <mã>` hoặc `DeepSeek: skip <mã>: <chi tiết>`. Mã hợp lệ: `small`, `big-file` (máy tự kiểm), `failed`, `no-balance`, `owner` (bắt buộc có chi tiết).

Commit có trước khi nhánh nhận chốt này (commit cha chưa có `scripts/checks/deepseek-check.mjs`) không bị kiểm tra, để không làm đỏ nhánh đang làm dở.

## Task 1: trailer rules

Write `scripts/checks/deepseek-trailer.mjs` (plain JavaScript ES module with JSDoc, no dependencies). Make `scripts/checks/deepseek-trailer.test.mjs` pass.

- Import `isProtected` from `../ds-task.mjs`.
- `export const SMALL_LINES = 30` and `export const BIG_FILE_BYTES = 25 * 1024`.
- `export function isDelegable(path)`: true when the path starts with `src/` or `scripts/`, ends with `.ts`, `.tsx` or `.mjs`, is not a test (`.test.` before the extension), and `isProtected(path)` is false.
- `export function deepseekLines(message)`: the trimmed text after `DeepSeek:` for every line that starts with exactly `DeepSeek:`. Accept CRLF. Lines starting with `#` never match.
- `export function checkCommit({ subject, message, files }, planExists)`: returns `null` when fine, else one English error string (no commit hash in it). `files` is `{ path, added, size }[]`, `added` = added lines, `size` = bytes after the commit. `planExists(path)` returns a boolean.
  1. Return `null` when the subject starts with `chore(release): ` or `Revert "`.
  2. Keep only files with `isDelegable(path)` and `added > 0`. None left: return `null`.
  3. No `DeepSeek:` line: return an error that contains `missing "DeepSeek:" line`, the file paths, and `docs/chien-luoc-ai.md`.
  4. Check every line, return the first error. A line is one of:
     - `<plan> task <id>, <n> tokens`, plan matching `docs/plans/<name>.md`, n a positive integer. When `planExists(plan)` is false the error contains `plan not found`.
     - `skip small`: the sum of `added` must be at most `SMALL_LINES`, else the error contains `not small`.
     - `skip big-file`: every kept file must have `size > BIG_FILE_BYTES`, else the error contains `not a big file` and the path of the first smaller file.
     - `skip failed: <detail>`, `skip no-balance: <detail>`, `skip owner: <detail>`: detail of at least 10 characters after trimming, else the error contains `needs a detail`.
     - `small` and `big-file` may also carry `: <detail>`.
     - Anything else: the error contains `not a valid DeepSeek line` and the line.

## Task 2: git command

Write `scripts/checks/deepseek-check.mjs` (plain JavaScript ES module, `#!/usr/bin/env node`, no dependencies). Make `scripts/checks/deepseek-check.test.mjs` pass. The test runs the script with `node` inside a temporary git repo, so every git call and file read uses `process.cwd()`.

- Use `execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })`, never a shell. Failed probes must not print git's stderr.
- Import `checkCommit` and `deepseekLines` from `./deepseek-trailer.mjs`. `planExists` checks the file in the current directory.
- `const SELF = 'scripts/checks/deepseek-check.mjs'`. A commit is checked only when its parent already contains SELF (`git cat-file -e <parent>:scripts/checks/deepseek-check.mjs`).
- Changed files come from `--numstat -z -M --diff-filter=d`. With `-z` a normal entry is `added\tdeleted\tpath\0`, a rename is `added\tdeleted\t\0old\0new\0` (use the new path). Binary files show `-` for added: treat as 0. Size is `git cat-file -s <rev>:<path>`, or `:<path>` for the staged file.
- Mode `--message <file>` (commit-msg hook): exit 0 when a merge is in progress (`git rev-parse -q --verify MERGE_HEAD` succeeds) or HEAD does not contain SELF. Otherwise read the message file, drop lines starting with `#`, take the first non-empty line as subject, use `git diff --cached` for files, and check.
- Mode with no arguments (CI): for each commit of `git rev-list --reverse --no-merges <merge-base of origin/main and HEAD>..HEAD` whose first parent contains SELF, check with `git show --format=` for files and `git log -1 --format=%B` for the message. Report all problems, not only the first.
- On a problem print to stderr `<short hash or "this commit">: <subject>` and the error on the next line, then `See "Bắt buộc: DeepSeek" in CLAUDE.md`, and exit 1.
- When fine, CI mode prints `deepseek:check OK (<n> commit(s) checked)` and, for each checked commit with a `DeepSeek:` line, `<short hash> <line>`. Hook mode prints nothing.
