import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_SELECTION } from '../row-selection'
import { useRowTable } from './useRowTable'

function Table({ onOpen, onDelete }: { onOpen: (id: number) => void; onDelete: () => void }) {
  const [selection, onSelection] = useState(EMPTY_SELECTION)
  const table = useRowTable<never>({
    order: [1, 2, 3, 4],
    selection,
    onSelection,
    editable: [],
    onOpen,
    onDelete,
  })
  return (
    <table {...table.tableProps}>
      <tbody>
        {[1, 2, 3, 4].map((id) => (
          <tr key={id} {...table.rowProps(id)}>
            <td>row {id}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const selected = () =>
  screen.getAllByRole('row', { selected: true }).map((row) => row.textContent?.trim())

describe('useRowTable with the keyboard only', () => {
  it('picks separate rows with Ctrl+arrow and Space, and unpicks one the same way', async () => {
    const user = userEvent.setup()
    render(<Table onOpen={vi.fn()} onDelete={vi.fn()} />)
    await user.tab()
    await user.keyboard('{ArrowDown}')
    expect(selected()).toEqual(['row 1'])
    await user.keyboard('{Control>}{ArrowDown}{ArrowDown}{/Control} ')
    expect(selected()).toEqual(['row 1', 'row 3'])
    expect(screen.getByRole('grid').getAttribute('aria-activedescendant')).toBe(
      screen.getByText('row 3').closest('tr')!.id,
    )
    await user.keyboard('{Control>}{ArrowUp}{ArrowUp}{/Control} ')
    expect(selected()).toEqual(['row 3'])
    await user.keyboard('{Control>}a{/Control}')
    expect(selected()).toHaveLength(4)
  })

  it('opens the current row with F2 when no cell can be edited in place', () => {
    const onOpen = vi.fn()
    render(<Table onOpen={onOpen} onDelete={vi.fn()} />)
    fireEvent.click(screen.getByText('row 2'))
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'F2' })
    expect(onOpen).toHaveBeenCalledWith(2)
  })
})
