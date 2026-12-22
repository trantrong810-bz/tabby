import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PinInput } from './PinInput'

interface HarnessProps {
  disabled?: boolean
  initialValue?: string
  onChange?: (value: string) => void
  onComplete?: (value: string) => void
}

/** Giữ value bằng useState như màn hình thật; luôn bật autoFocus và nhãn "Mã PIN". */
function Harness({ disabled, initialValue = '', onChange, onComplete }: HarnessProps) {
  const [value, setValue] = useState(initialValue)
  return (
    <PinInput
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
      onComplete={onComplete}
      label="Mã PIN"
      autoFocus
      disabled={disabled}
    />
  )
}

const boxes = () => screen.getAllByLabelText<HTMLInputElement>(/^Mã PIN \d\/6$/)
const values = () =>
  boxes()
    .map((box) => box.value)
    .join('')
const focused = () => document.activeElement

describe('PinInput', () => {
  it('empty boxes: clicking box 5 moves the cursor to box 1', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(boxes()[4]!)
    expect(focused()).toBe(boxes()[0])
  })

  it('with 12 typed: clicking box 6 focuses box 3, and box 1 stays reachable', async () => {
    const user = userEvent.setup()
    render(<Harness initialValue="12" />)
    await user.click(boxes()[5]!)
    expect(focused()).toBe(boxes()[2])
    await user.click(boxes()[0]!)
    expect(focused()).toBe(boxes()[0])
  })

  it('typing 123456: last onChange gets 123456 and onComplete fires once', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onComplete = vi.fn()
    render(<Harness onChange={onChange} onComplete={onComplete} />)
    await user.click(boxes()[0]!)
    await user.keyboard('123456')
    expect(onChange).toHaveBeenLastCalledWith('123456')
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete).toHaveBeenCalledWith('123456')
  })

  it('pasting 987654 into box 1 completes with 987654', async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<Harness onComplete={onComplete} />)
    await user.click(boxes()[0]!)
    await user.paste('987654')
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete).toHaveBeenCalledWith('987654')
    expect(values()).toBe('987654')
  })

  it('backspace on an empty box removes the previous digit and focuses its box', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(boxes()[0]!)
    await user.keyboard('12')
    expect(focused()).toBe(boxes()[2])
    await user.keyboard('{Backspace}')
    expect(values()).toBe('1')
    expect(focused()).toBe(boxes()[1])
  })

  it('disabled then enabled with an empty value focuses box 1', () => {
    const { rerender } = render(<Harness disabled />)
    expect(boxes().every((box) => box.disabled)).toBe(true)
    rerender(<Harness disabled={false} />)
    expect(focused()).toBe(boxes()[0])
  })
})
