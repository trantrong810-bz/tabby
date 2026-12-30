// Kênh IPC: Quản lý proxy. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  validateImportDecisions,
  validateImportToken,
  validateProxyInput,
} from '../../shared/proxies'
import {
  ValidationError,
  validateId,
  validateIdList,
  validatePinAttempt,
} from '../../shared/validation'
import type { Handle, IpcDeps } from './types'

export function registerProxies(handle: Handle, { proxies }: IpcDeps): void {
  handle(IPC.proxiesList, () => proxies.list())
  handle(IPC.proxiesCreate, (input) => proxies.create(validateProxyInput(input)))
  handle(IPC.proxiesUpdate, (id, input) =>
    proxies.update(validateId(id), validateProxyInput(input)),
  )
  handle(IPC.proxiesRevealPassword, (id) => proxies.revealPassword(validateId(id)))
  handle(IPC.proxiesRemove, (ids) => proxies.remove(validateIdList(ids)))
  handle(IPC.proxiesCheck, (ids) => proxies.check(validateIdList(ids)))
  handle(IPC.proxiesTest, (input, id) =>
    proxies.test(validateProxyInput(input), id === null ? null : validateId(id)),
  )
  handle(IPC.proxiesImportText, (text) => {
    if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
    return proxies.previewText(text)
  })
  handle(IPC.proxiesImportFile, () => proxies.previewFile())
  handle(IPC.proxiesImportCommit, (token, decisions) =>
    proxies.commit(validateImportToken(token), validateImportDecisions(decisions)),
  )
  handle(IPC.proxiesExportFile, (pin) =>
    proxies.exportFile(pin === null ? null : validatePinAttempt(pin)),
  )
}
