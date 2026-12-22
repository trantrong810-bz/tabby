import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType, McpAuditEntry, McpStatus } from '../../../shared/types'
import { McpAuditLog } from './McpAuditLog'
import { McpScope } from './McpScope'
import { McpSettings } from './McpSettings'
import { SettingsDirtyContext } from './SettingsDirty'
import { Tabs } from './Tabs'

type McpTab = 'settings' | 'scope' | 'audit'

export interface McpScreenProps {
  types: AccountType[]
  accounts: Account[]
  /** Gọi sau khi bật/tắt MCP cho loại/tài khoản để App tải lại danh sách. */
  onDataChanged: () => void
}

/** Mục MCP cho AI: 3 tab con (cài đặt, tài khoản agent được thấy, nhật ký). Mở là vào tab cài đặt. */
export function McpScreen({ types, accounts, onDataChanged }: McpScreenProps) {
  const { t } = useTranslation()
  const { guard } = useContext(SettingsDirtyContext)
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [entries, setEntries] = useState<McpAuditEntry[]>([])
  const [tab, setTab] = useState<McpTab>('settings')

  useEffect(() => {
    let cancelled = false
    void window.api
      .getMcpStatus()
      .then((s) => {
        if (!cancelled) setStatus(s)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // Mở tab Nhật ký thì tải một lần; sau đó chỉ tải khi bấm "Làm mới" (không tự cập nhật).
  useEffect(() => {
    if (tab !== 'audit') return
    let cancelled = false
    void window.api
      .listMcpAudit()
      .then((list) => {
        if (!cancelled) setEntries(list)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [tab])

  if (!status) {
    return (
      <div className="mcp-screen">
        <p>{t('mcp.loading')}</p>
      </div>
    )
  }

  const update = (p: Promise<McpStatus>): void => {
    void p.then(setStatus).catch(() => undefined)
  }
  const refreshAudit = (): void => {
    void window.api
      .listMcpAudit()
      .then(setEntries)
      .catch(() => undefined)
  }

  return (
    <div className="mcp-screen">
      <h2 id="mcp-screen-title">{t('mcp.open')}</h2>
      <Tabs
        label={t('mcp.tabsLabel')}
        idPrefix="mcp"
        items={[
          { id: 'settings', label: t('mcp.tabSettings') },
          { id: 'scope', label: t('mcp.scope') },
          { id: 'audit', label: t('mcp.audit') },
        ]}
        value={tab}
        onChange={(next) => next !== tab && guard(() => setTab(next))}
      />
      <div
        role="tabpanel"
        id={`mcp-panel-${tab}`}
        aria-labelledby={`mcp-tab-${tab}`}
        className="mcp-panel"
      >
        {tab === 'settings' && (
          <McpSettings
            status={status}
            onSetEnabled={(enabled) => update(window.api.setMcpEnabled(enabled))}
            onSetPort={(port) => update(window.api.setMcpPort(port))}
            onRegenerateToken={() => update(window.api.regenerateMcpToken())}
            onCopy={(text) => navigator.clipboard.writeText(text)}
          />
        )}
        {tab === 'scope' && (
          <McpScope
            types={types}
            accounts={accounts}
            onSetTypeMcp={(typeId, enabled) => {
              void window.api.setAccountTypeMcp(typeId, enabled).then(onDataChanged)
            }}
            onSetTypePageControl={(typeId, enabled) => {
              void window.api.setAccountTypePageControl(typeId, enabled).then(onDataChanged)
            }}
            onSetTypeAiNotes={(typeId, notes) => {
              void window.api.setAccountTypeAiNotes(typeId, notes).then(onDataChanged)
            }}
            onSetAccountMcp={(accountId, enabled) => {
              void window.api.setAccountMcp(accountId, enabled).then(onDataChanged)
            }}
          />
        )}
        {tab === 'audit' && <McpAuditLog entries={entries} onRefresh={refreshAudit} />}
      </div>
    </div>
  )
}
