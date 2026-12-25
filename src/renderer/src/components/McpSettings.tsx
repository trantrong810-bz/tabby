import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { McpStatus } from '../../../shared/types'
import { MASKED_TOKEN, MCP_AGENTS, mcpSnippets, type McpAgent } from '../mcp-snippets'
import { CodeBlock } from './CodeBlock'
import { Tabs } from './Tabs'
import { ChevronRightIcon } from './icons'

export interface McpSettingsProps {
  status: McpStatus
  onSetEnabled: (enabled: boolean) => void
  /** Chỉ gọi với số nguyên 1024–65535. */
  onSetPort: (port: number) => void
  onRegenerateToken: () => void
  onCopy: (text: string) => Promise<void> | void
}

function parsePort(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const port = Number(trimmed)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null
  return port
}

/**
 * Tab "Cài đặt MCP cho Claude và AI agent": bật server, cổng, lệnh kết nối; mã truy cập gập trong mục
 * "Nâng cao". Ô "Bật MCP server" lưu ngay; ô Cổng lưu khi rời ô hoặc bấm Enter. Các nút khác làm
 * ngay, không còn nút Lưu ở chân hộp Cài đặt.
 */
export function McpSettings({
  status,
  onSetEnabled,
  onSetPort,
  onRegenerateToken,
  onCopy,
}: McpSettingsProps) {
  const { t } = useTranslation()
  const [portText, setPortText] = useState(String(status.port))
  const [portError, setPortError] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [agent, setAgent] = useState<McpAgent>('claudeCode')
  const lastSentPort = useRef<number | null>(null)

  const commitPort = (): void => {
    const port = parsePort(portText)
    if (port === null) {
      setPortError(true)
      return
    }
    setPortError(false)
    if (port === status.port || port === lastSentPort.current) return
    lastSentPort.current = port
    onSetPort(port)
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    commitPort()
  }

  const snippets = mcpSnippets(status.bridge)
  const agentLabel = (a: McpAgent): string => t(`mcp.agents.${a}`)

  const stateText = status.running
    ? t('mcp.running', { url: status.url })
    : status.enabled
      ? t('mcp.error', { error: status.error ?? '' })
      : t('mcp.stopped')

  return (
    <section className="mcp-settings">
      <form className="mcp-settings-form" noValidate onSubmit={submit}>
        <label>
          <input
            type="checkbox"
            checked={status.enabled}
            onChange={(event) => onSetEnabled(event.target.checked)}
          />
          <span>{t('mcp.enable')}</span>
        </label>
        <p className="mcp-state">{stateText}</p>

        <div className="field mcp-port">
          <label className="field-label" htmlFor="mcp-port">
            {t('mcp.port')}
          </label>
          <input
            id="mcp-port"
            className="input"
            type="number"
            min={1024}
            max={65535}
            value={portText}
            aria-invalid={portError || undefined}
            aria-describedby={portError ? 'mcp-port-error' : undefined}
            onChange={(event) => {
              lastSentPort.current = null
              setPortText(event.target.value)
            }}
            onBlur={commitPort}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
              if (portText === String(status.port)) return
              event.preventDefault()
              event.stopPropagation()
              setPortText(String(status.port))
              setPortError(false)
            }}
          />
          {portError && (
            <p id="mcp-port-error" className="field-error" role="alert">
              {t('mcp.portInvalid')}
            </p>
          )}
        </div>
      </form>

      <h3>{t('mcp.connect')}</h3>
      <Tabs
        label={t('mcp.connect')}
        idPrefix="mcp-agent"
        variant="segmented"
        items={MCP_AGENTS.map((id) => ({ id, label: agentLabel(id) }))}
        value={agent}
        onChange={setAgent}
      />
      <div
        role="tabpanel"
        id={`mcp-agent-panel-${agent}`}
        aria-labelledby={`mcp-agent-tab-${agent}`}
        className="mcp-agent-panel"
      >
        <p className="field-hint">{t(`mcp.agentHints.${agent}`)}</p>
        <CodeBlock key={agent} label={agentLabel(agent)} code={snippets[agent]} onCopy={onCopy} />
      </div>
      <p className="mcp-note">{t('mcp.webNote')}</p>
      <details className="mcp-advanced">
        <summary className="disclosure">
          <ChevronRightIcon />
          {t('mcp.advanced')}
        </summary>
        <p className="field-hint">{t('mcp.tokenHint')}</p>
        <div className="mcp-token-row">
          <CodeBlock
            label={t('mcp.token')}
            code={showToken ? status.token : MASKED_TOKEN}
            copyText={status.token}
            onCopy={onCopy}
          />
          <div className="mcp-token-actions">
            <button type="button" className="btn" onClick={() => setShowToken((value) => !value)}>
              {showToken ? t('mcp.hideToken') : t('mcp.showToken')}
            </button>
            <button type="button" className="btn" onClick={onRegenerateToken}>
              {t('mcp.regenerate')}
            </button>
          </div>
        </div>
      </details>
    </section>
  )
}
