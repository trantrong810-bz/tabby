// Nối ngủ/đóng tab (main/lifecycle.ts) và đo RAM (main/metrics.ts) với Electron.
import { app } from 'electron'
import { freemem, totalmem } from 'node:os'
import { accountDisplayName } from '../shared/account-name'
import type { Repository } from '../shared/repository-contract'
import type { MetricsSample } from '../shared/types'
import type { E2eEnv } from './e2e-env'
import type { FileDialogs } from './file-dialogs'
import type { LifecycleController, MetricsController } from './ipc/types'
import { readLifecycleSettings, TabLifecycle, writeLifecycleSettings } from './lifecycle'
import { buildSample, MetricsRecorder, toCsv } from './metrics'
import type { TabManager } from './tabs'

export interface LifecycleSetupDeps {
  tabs: TabManager
  repo: Pick<Repository, 'listAccounts'>
  settings: { get(key: string): string | null; set(key: string, value: string): void }
  env: E2eEnv
  files: FileDialogs
  language(): 'vi' | 'en'
  publish(sample: MetricsSample): void
}

export interface LifecycleSetup {
  lifecycle: TabLifecycle
  /** Dùng chung cho giao diện (IPC) và AI (MCP). */
  controller: LifecycleController
  recorder: MetricsRecorder
  metrics: MetricsController
}

export function setupLifecycle(deps: LifecycleSetupDeps): LifecycleSetup {
  const { tabs, repo, settings, env } = deps
  const read = (): ReturnType<typeof readLifecycleSettings> =>
    readLifecycleSettings((key) => settings.get(key))
  // Chỉ khi chạy từ mã nguồn (e2e): rút ngắn "phút", chu kỳ kiểm tra và RAM máy để thử nhanh.
  const e2eTotalMB = env.number('TABBY_E2E_TOTAL_MB')
  const lifecycle = new TabLifecycle({
    tabs,
    accounts: () => repo.listAccounts(),
    settings: read,
    memory: () => {
      const processes = app.getAppMetrics()
      return {
        appMemoryKB: processes.reduce((sum, p) => sum + p.memory.workingSetSize, 0),
        byPid: new Map(processes.map((p) => [p.pid, p.memory.workingSetSize])),
      }
    },
    totalSystemKB: () =>
      e2eTotalMB !== undefined ? e2eTotalMB * 1024 : Math.round(totalmem() / 1024),
    minuteMs: env.number('TABBY_E2E_MINUTE_MS'),
    tickMs: env.number('TABBY_E2E_TICK_MS'),
  })
  const recorder = new MetricsRecorder({
    collect: () => {
      const labels = new Map(repo.listAccounts().map((a) => [a.id, accountDisplayName(a)]))
      return buildSample({
        now: new Date(),
        processes: app.getAppMetrics(),
        tabs: tabs.processes().map((t) => ({
          ...t,
          label:
            labels.get(t.accountId) ??
            (t.accountId < 0 ? (deps.language() === 'vi' ? 'Trống' : 'Empty') : ''),
        })),
        freeSystemKB: Math.round(freemem() / 1024),
        totalSystemKB: Math.round(totalmem() / 1024),
        ramCapKB: lifecycle.capKB(),
        rotating: lifecycle.rotating(),
      })
    },
    publish: (sample) => deps.publish(sample),
  })
  return {
    lifecycle,
    recorder,
    controller: {
      get: read,
      set: (value) => {
        writeLifecycleSettings((key, v) => settings.set(key, v), value)
        return read()
      },
      accountChanged: (account) => {
        if (account.alwaysOn) tabs.ensureRunning(account.id)
      },
    },
    metrics: {
      latest: () => recorder.latest(),
      exportCsv: async () => {
        const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
        const filter = { name: 'CSV', extensions: ['csv'] }
        return deps.files.saveText(`tabby-ram-${stamp}.csv`, filter, () =>
          toCsv(recorder.history()),
        )
      },
    },
  }
}
