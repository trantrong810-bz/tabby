/** Biến môi trường chỉ có tác dụng khi chạy từ mã nguồn (e2e). */
export interface E2eEnv {
  text(name: string): string | undefined
  number(name: string): number | undefined
}

export function createE2eEnv(packaged: boolean, env: NodeJS.ProcessEnv): E2eEnv {
  return {
    text(name) {
      if (packaged) return undefined
      const v = env[name]
      return v ? v : undefined
    },
    number(name) {
      if (packaged) return undefined
      const v = Number(env[name])
      return Number.isFinite(v) && v > 0 ? v : undefined
    },
  }
}
