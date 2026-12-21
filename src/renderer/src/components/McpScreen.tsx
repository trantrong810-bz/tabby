import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType, McpAuditEntry, McpStatus } from '../../../shared/types'
import { McpAuditLog } from './McpAuditLog'
import { McpSettings } from './McpSettings'

export interface McpScreenProps {
  types: AccountType[]
  accounts: Account[]
  /** Gọi sau khi bật/tắt MCP cho loại/tài khoản để App tải lại danh sách. */
  onDataChanged: () => void
}

/** Màn MCP: cài đặt server + phạm vi, và nhật ký lệnh của agent. */
export function McpScreen({ types, accounts, onDataChanged }: McpScreenProps) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [entries, setEntries] = useState<McpAuditEntry[]>([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void window.api
      .getMcpStatus()
      .then((s) => {
        if (!cancelled) setStatus(s)
      })
      .catch(() => undefined)
    void window.api
      .listMcpAudit()
      .then((list) => {
        if (!cancelled) setEntries(list)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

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
      <McpSettings
        status={status}
        types={types}
        accounts={accounts}
        onSetEnabled={(enabled) => update(window.api.setMcpEnabled(enabled))}
        onSetPort={(port) => update(window.api.setMcpPort(port))}
        onRegenerateToken={() => update(window.api.regenerateMcpToken())}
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
        onCopy={(text) => {
          void navigator.clipboard.writeText(text).then(() => setCopied(true))
        }}
      />
      {copied && <p role="status">{t('mcp.copied')}</p>}
      <McpAuditLog entries={entries} onRefresh={refreshAudit} />
    </div>
  )
}
