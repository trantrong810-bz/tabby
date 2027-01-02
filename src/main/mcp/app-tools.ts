// Tool MCP về app: RAM, cài đặt, theme, phiên bản. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import { THEME_CHOICES, type ThemeChoice, type ThemeState } from '../../shared/theme'
import { type AppBehavior, STARTUP_MODES, type TabLifecycleSettings } from '../../shared/types'
import { validateAppBehaviorPatch, validateTabLifecycleSettings } from '../../shared/validation'
import { id, type ToolDef, type ToolDeps, visibleAccount, visibleScope, visibleTabs } from './scope'
import { instructionsFor } from './server'
import { pick } from './tool-helpers'

const THEMES_HELP =
  'modern (navy frame, light content), light, dark (sites with a dark mode turn dark too) or system (light or dark like Windows).'

const themeView = (s: ThemeState) => ({ choice: s.choice, shown: s.theme })

const tabSettingsView = (s: TabLifecycleSettings) => ({
  sleep_after_minutes: s.sleepAfterMinutes,
  close_after_minutes: s.closeAfterMinutes,
  ram_cap_percent: s.ramCapPercent,
  rotation_minutes: s.rotationMinutes,
})

/** Tài khoản chọn sẵn mà AI không được thấy chỉ báo số lượng. */
const behaviorView = (b: AppBehavior, d: ToolDeps) => {
  const visible = new Set(visibleScope(d.repo).accounts.map((a) => a.id))
  const shown = b.startupAccounts.filter((x) => visible.has(x))
  return {
    close_to_tray: b.closeToTray,
    start_with_windows: b.startWithWindows,
    on_startup: b.startupMode,
    startup_account_ids: shown,
    startup_hidden_accounts: b.startupAccounts.length - shown.length,
  }
}

const STARTUP_HELP =
  'on_startup: what Tabby opens when it starts: welcome (no accounts), continue (the browsers and tabs of last time) or accounts (startup_account_ids, each at its home page). Always-on accounts open in every case.'

export const METRICS_TOOLS: ToolDef[] = [
  {
    name: 'get_memory_metrics',
    description: 'Latest RAM sample: app total, free system RAM and RAM of visible tabs (MB).',
    input: {},
    run: (_a, d) => {
      const s = d.metrics()
      if (!s) return null
      const visible = new Set(visibleTabs(d).map((t) => t.id))
      const mb = (kb: number) => Math.round(kb / 1024)
      return {
        time: s.time,
        app_memory_mb: mb(s.appMemoryKB),
        free_system_mb: mb(s.freeSystemKB),
        total_system_mb: mb(s.totalSystemKB),
        tabs: s.tabs
          .filter((t) => visible.has(t.accountId))
          .map((t) => ({ account_id: t.accountId, memory_mb: mb(t.memoryKB) })),
      }
    },
  },
]

export const APP_TOOLS: ToolDef[] = [
  {
    name: 'get_tab_settings',
    description:
      'App settings for idle tabs: minutes before a tab sleeps and closes, RAM cap (% of the computer) and rotation minutes.',
    input: {},
    run: (_a, d) => tabSettingsView(d.manage.tabSettings.get()),
  },
  {
    name: 'update_tab_settings',
    description:
      'Change the app settings for idle tabs; fields left out stay the same. close_after_minutes must be greater than sleep_after_minutes.',
    input: {
      sleep_after_minutes: z.number().int().optional(),
      close_after_minutes: z.number().int().optional(),
      ram_cap_percent: z.number().int().optional(),
      rotation_minutes: z.number().int().optional(),
    },
    run: (a, d) => {
      const next = validateTabLifecycleSettings({
        ...d.manage.tabSettings.get(),
        ...pick(a, {
          sleep_after_minutes: 'sleepAfterMinutes',
          close_after_minutes: 'closeAfterMinutes',
          ram_cap_percent: 'ramCapPercent',
          rotation_minutes: 'rotationMinutes',
        }),
      })
      return tabSettingsView(d.manage.tabSettings.set(next))
    },
  },
  {
    name: 'get_app_theme',
    description: `The look of the Tabby app. choice: ${THEMES_HELP} shown: the look in use now.`,
    input: {},
    run: (_a, d) => themeView(d.manage.theme.state()),
  },
  {
    name: 'set_app_theme',
    description: `Change the look of the Tabby app at once, only when the user asks. ${THEMES_HELP}`,
    input: { theme: z.enum(THEME_CHOICES) },
    run: (a, d) => themeView(d.manage.theme.set(a.theme as ThemeChoice)),
  },
  {
    name: 'get_app_info',
    description: `Call this first for each new request that uses Tabby. Returns the version of Tabby running now, its update status and instructions, the current guide to these tools: Tabby may have been updated since you connected, so follow it instead of an older one. close_to_tray: the window close button hides Tabby in the system tray and accounts keep running. start_with_windows: null when not available. ${STARTUP_HELP} startup_hidden_accounts: how many chosen accounts you cannot see.`,
    input: {},
    run: (_a, d) => {
      const info = d.manage.app()
      return {
        ...info,
        ...behaviorView(d.manage.background.behavior(), d),
        instructions: instructionsFor(info.version),
      }
    },
  },
  {
    name: 'update_app_settings',
    description: `Change how Tabby starts and runs in the background, only when the user asks. close_to_tray: the window close button hides Tabby in the system tray instead of quitting. start_with_windows: start in the tray when Windows starts. ${STARTUP_HELP} startup_account_ids replaces the list; chosen accounts you cannot see stay in it.`,
    input: {
      close_to_tray: z.boolean().optional(),
      start_with_windows: z.boolean().optional(),
      on_startup: z.enum(STARTUP_MODES).optional(),
      startup_account_ids: z.array(id).optional(),
    },
    run: (a, d) => {
      const { background } = d.manage
      const patch = validateAppBehaviorPatch(
        pick(a, {
          close_to_tray: 'closeToTray',
          start_with_windows: 'startWithWindows',
          on_startup: 'startupMode',
          startup_account_ids: 'startupAccounts',
        }),
      )
      if (patch.startupAccounts) {
        for (const accountId of patch.startupAccounts) visibleAccount(d.repo, accountId)
        const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
        const hidden = background.behavior().startupAccounts.filter((x) => !visible.has(x))
        patch.startupAccounts = [...patch.startupAccounts, ...hidden]
      }
      return behaviorView(background.set(patch), d)
    },
  },
]
