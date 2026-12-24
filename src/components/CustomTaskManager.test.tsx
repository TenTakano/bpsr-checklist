import { useReducer } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ALL_TASKS_WEEKDAY,
  customTask,
  storeWithCharacter,
} from '../test/fixtures'
import { StoreContext, type StoreStatus } from '../store/context'
import { reducer } from '../store/reducer'
import type { CustomTask } from '../store/schema'
import { CustomTaskManager } from './CustomTaskManager'

const StatefulManager = ({
  customTasks,
  status = 'ok',
}: {
  customTasks: CustomTask[]
  status?: StoreStatus
}) => {
  const [store, dispatch] = useReducer(reducer, {
    ...storeWithCharacter(),
    customTasks,
  })
  return (
    <StoreContext.Provider
      value={{
        store,
        status,
        message: null,
        gameWeekday: ALL_TASKS_WEEKDAY,
        dispatch,
      }}
    >
      <CustomTaskManager />
    </StoreContext.Provider>
  )
}

const TASKS = [customTask('milestone'), customTask('daily')]

const rowTexts = () =>
  screen.getAllByRole('listitem').map((row) => row.textContent)

describe('CustomTaskManager', () => {
  it('lists by category, edits inline and deletes after confirmation, keeping focus', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<StatefulManager customTasks={TASKS} />)
    expect(rowTexts()).toEqual([
      expect.stringContaining('Custom dailyデイリー・1回'),
      expect.stringContaining('Custom milestoneマイルストーン・1回'),
    ])
    const editName = 'Custom daily を編集'

    await user.click(screen.getByRole('button', { name: editName }))
    expect(screen.getByLabelText('名前')).toHaveFocus()
    await user.type(screen.getByLabelText('名前'), ' discarded')
    await user.click(screen.getByRole('button', { name: 'キャンセル' }))
    expect(screen.getByRole('button', { name: editName })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: editName }))
    const form = within(screen.getAllByRole('listitem')[0])
    await user.click(form.getByLabelText('ウィークリー'))
    await user.clear(form.getByLabelText('回数'))
    await user.type(form.getByLabelText('回数'), '3{Enter}')
    expect(rowTexts()[0]).toContain('Custom dailyウィークリー・3回')
    expect(screen.getByRole('button', { name: editName })).toHaveFocus()

    const remove = screen.getByRole('button', { name: 'Custom daily を削除' })
    await user.click(remove)
    expect(rowTexts()).toHaveLength(2)

    confirm.mockReturnValue(true)
    await user.click(remove)
    expect(rowTexts()).toHaveLength(1)
    expect(
      screen.getByRole('heading', { name: 'カスタムタスク' }),
    ).toHaveFocus()

    await user.click(
      screen.getByRole('button', { name: 'Custom milestone を削除' }),
    )
    expect(
      screen.getByText('カスタムタスクはまだありません。'),
    ).toBeInTheDocument()
  })

  it('cannot be operated when readonly', () => {
    render(<StatefulManager customTasks={TASKS} status="readonly" />)
    for (const button of screen.getAllByRole('button')) {
      expect(button).toBeDisabled()
    }
  })
})
