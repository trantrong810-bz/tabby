import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { expect, it } from 'vitest'
import { newMcpServer } from './server'
import { DATA_TOOLS, registerTools, type ToolDeps, TOOLS } from './tools'

// Chốt những gì AI thấy khi kết nối: tên, mô tả, tham số và thứ tự của mọi tool. Cố ý đổi tool thì chạy
// `npx vitest run src/main/mcp/tool-list.test.ts -u` rồi đọc lại phần đổi trong file .snap.
it('shows agents the same tools, descriptions and inputs', async () => {
  const server = newMcpServer('1.0.0')
  registerTools(server, {} as ToolDeps, () => undefined, null)
  const client = new Client({ name: 'test', version: '1.0.0' })
  const [ours, theirs] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(ours), client.connect(theirs)])
  const { tools } = await client.listTools()
  await client.close()
  expect(tools).toHaveLength(67)
  expect(tools).toMatchSnapshot()
})

it('reloads the app data after these tools', () => {
  expect(TOOLS.filter((t) => DATA_TOOLS.has(t.name)).map((t) => t.name)).toMatchSnapshot()
})
