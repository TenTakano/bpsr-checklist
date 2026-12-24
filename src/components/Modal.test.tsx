import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

describe('Modal', () => {
  it('stays open while composing text or dragging a selection out, and closes on Escape or an overlay click', async () => {
    const onClose = vi.fn()
    render(
      <Modal title="タイトル" onClose={onClose}>
        <input aria-label="名前" />
      </Modal>,
    )
    const input = screen.getByLabelText('名前')
    const overlay = screen.getByRole('dialog').parentElement!

    fireEvent.keyDown(input, { key: 'Escape', isComposing: true })
    fireEvent.mouseDown(input)
    fireEvent.click(overlay)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    await userEvent.click(overlay)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
