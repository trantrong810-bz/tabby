---
bump: patch
---

## User

## Developer

- Split the MCP tools into one file per area (src/main/mcp/<area>-tools.ts); tools.ts only joins the lists and runs the tools, and manage-tools.ts is gone.
- Replace DATA_TOOLS and MANAGE_DATA_TOOLS with a changesData flag on each tool, and pin the tool list agents see with a snapshot test.
- Write the old database of a migration test in one transaction (it timed out on Windows CI), and print every failed check of an e2e scenario, not only its last lines.
