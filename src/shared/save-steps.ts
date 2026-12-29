import type { SaveAnswers, SaveCheck } from './types'

/** Việc kế tiếp khi lưu tài khoản từ một trang (ô 10 đến 19 của flow). */
export type SaveStep = 'signedOut' | 'askSignIn' | 'askExisting' | 'askMove' | 'save'

/** Giao diện, MCP và main dùng chung: main tính lại lúc lưu nên không ai bỏ qua được bước nào. */
export function nextSaveStep(check: SaveCheck, answers: SaveAnswers): SaveStep {
  if (check.signIn === 'out') return 'signedOut'
  if (check.signIn === 'maybeOut' && !answers.signIn) return 'askSignIn'
  const { existing } = check
  const { account } = answers
  if (typeof account === 'number') {
    if (existing?.accountId !== account || existing.open) return 'askExisting'
  } else if (existing && account !== 'new') return 'askExisting'
  if (check.move === 'warn' && !answers.move) return 'askMove'
  return 'save'
}
