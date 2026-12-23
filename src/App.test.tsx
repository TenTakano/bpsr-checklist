import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { DAILY_TASKS, WEEKLY_TASKS } from './data/projectTasksResolver'
import { getTaskLabel } from './data/taskLabel'
import {
  RECOVERED_MESSAGE,
  RESET_EVALUATION_INTERVAL_MS,
} from './store/StoreProvider'
import { STORAGE_KEY } from './store/persistence'

describe('App', () => {
  it('BPSR Checklist の見出しを表示する', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'BPSR Checklist' }),
    ).toBeInTheDocument()
  })

  it('テーマトグルボタンでテーマを切り替える', async () => {
    const user = userEvent.setup()
    render(<App />)

    const toggle = screen.getByRole('button', {
      name: 'ダークモードに切り替え',
    })
    expect(document.documentElement.dataset.theme).toBe('light')

    await user.click(toggle)

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(
      screen.getByRole('button', { name: 'ライトモードに切り替え' }),
    ).toBeInTheDocument()
  })
})

describe('App / 設定モーダル', () => {
  it('既定では閉じている', () => {
    render(<App />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('開閉ボタンでモーダルを開閉する', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '設定を開く' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('キャラクター名')).toHaveFocus()

    await user.click(screen.getByRole('button', { name: '閉じる' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Escキーでモーダルを閉じる', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '設定を開く' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('オーバーレイクリックでモーダルを閉じる', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)

    await user.click(screen.getByRole('button', { name: '設定を開く' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    const overlay = container.querySelector('.modal-overlay')
    if (overlay === null) {
      throw new Error('overlay not found')
    }
    await user.click(overlay)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('閉じるとフォーカスが歯車ボタンへ戻る', async () => {
    const user = userEvent.setup()
    render(<App />)

    const gearButton = screen.getByRole('button', { name: '設定を開く' })
    await user.click(gearButton)
    await user.click(screen.getByRole('button', { name: '閉じる' }))

    expect(gearButton).toHaveFocus()
  })
})

describe('App / セクションの表示タスク設定導線', () => {
  const addCharacterAndCloseSettings = async (
    user: ReturnType<typeof userEvent.setup>,
  ) => {
    await user.click(screen.getByRole('button', { name: '設定を開く' }))
    await user.type(screen.getByLabelText('キャラクター名'), 'Alice')
    await user.click(screen.getByRole('button', { name: '追加' }))
    await user.click(screen.getByRole('button', { name: '閉じる' }))
  }

  it.each([
    { index: 0, heading: 'デイリー' },
    { index: 1, heading: 'ウィークリー' },
  ])(
    '表示タスク設定ボタンから開くと該当セクションの見出しにフォーカスする ($heading)',
    async ({ index, heading }) => {
      const user = userEvent.setup()
      render(<App />)
      await addCharacterAndCloseSettings(user)

      const sectionAction = screen.getAllByRole('button', {
        name: '表示タスク設定',
      })[index]
      await user.click(sectionAction)

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(
        screen.getByRole('heading', { name: heading, level: 4 }),
      ).toHaveFocus()
    },
  )

  it.each([
    { index: 0, heading: 'デイリー' },
    { index: 1, heading: 'ウィークリー' },
  ])(
    '表示タスク設定ボタンから開いて閉じるとフォーカスが起点ボタンへ戻る ($heading)',
    async ({ index }) => {
      const user = userEvent.setup()
      render(<App />)
      await addCharacterAndCloseSettings(user)

      const sectionAction = screen.getAllByRole('button', {
        name: '表示タスク設定',
      })[index]
      await user.click(sectionAction)
      await user.click(screen.getByRole('button', { name: '閉じる' }))

      expect(sectionAction).toHaveFocus()
    },
  )

  it('起点ボタンがDOMから外れている場合は歯車ボタンへフォーカスが戻る', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    render(<App />)
    // A fresh session already ships with one default (NoName) character, so
    // adding Alice here leaves two characters to delete below.
    await addCharacterAndCloseSettings(user)

    const gearButton = screen.getByRole('button', { name: '設定を開く' })
    const dailySectionAction = screen.getAllByRole('button', {
      name: '表示タスク設定',
    })[0]
    await user.click(dailySectionAction)

    let deleteButtons = screen.getAllByRole('button', { name: '削除' })
    while (deleteButtons.length > 0) {
      await user.click(deleteButtons[0])
      deleteButtons = screen.queryAllByRole('button', { name: '削除' })
    }
    expect(
      screen.queryAllByRole('button', { name: '表示タスク設定' }),
    ).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: '閉じる' }))

    expect(gearButton).toHaveFocus()
  })
})

describe('App / タスク表示設定とマトリクスの連動', () => {
  it('タスク表示のチェックを外すとマトリクスから該当行が消える', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '設定を開く' }))
    await user.type(screen.getByLabelText('キャラクター名'), 'Alice')
    await user.click(screen.getByRole('button', { name: '追加' }))

    const taskLabel = getTaskLabel(DAILY_TASKS[0])
    const checkbox = screen.getByLabelText(taskLabel)
    expect(checkbox).toBeChecked()
    expect(screen.getByTitle(taskLabel)).toBeInTheDocument()

    await user.click(checkbox)
    expect(checkbox).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: '閉じる' }))
    expect(screen.queryByTitle(taskLabel)).not.toBeInTheDocument()
  })
})

describe('App / 回帰レイドのまとめ表示', () => {
  it('切り替えるとマトリクス・サマリー・表示設定に反映し、進捗は別々に保つ', async () => {
    const user = userEvent.setup()
    render(<App />)
    const findTask = (id: string) => {
      const task = WEEKLY_TASKS.find((candidate) => candidate.id === id)
      if (task === undefined) {
        throw new Error(`task not found: ${id}`)
      }
      return getTaskLabel(task)
    }
    const separateLabel = findTask('s1_raid')
    const mergedLabel = findTask('regression_raid')
    const weeklySummary = () =>
      screen.getByRole('progressbar', { name: 'ウィークリーの全体進捗' })
        .nextElementSibling
    const toggleMerge = async () => {
      await user.click(screen.getByRole('button', { name: '設定を開く' }))
      await user.click(screen.getByLabelText('回帰レイドをまとめて表示する'))
    }
    const closeSettings = () =>
      user.click(screen.getByRole('button', { name: '閉じる' }))

    await user.click(
      screen.getByRole('button', { name: `NoName ${separateLabel}` }),
    )
    const separateTotal = WEEKLY_TASKS.length - 1
    expect(weeklySummary()).toHaveTextContent(`1 / ${separateTotal}`)

    await toggleMerge()
    expect(screen.getByLabelText(mergedLabel)).toBeInTheDocument()
    expect(screen.queryByLabelText(separateLabel)).not.toBeInTheDocument()
    await closeSettings()
    expect(screen.getByTitle(mergedLabel)).toBeInTheDocument()
    expect(screen.queryByTitle(separateLabel)).not.toBeInTheDocument()
    expect(weeklySummary()).toHaveTextContent(`0 / ${WEEKLY_TASKS.length - 3}`)

    await toggleMerge()
    await closeSettings()
    expect(screen.queryByTitle(mergedLabel)).not.toBeInTheDocument()
    expect(weeklySummary()).toHaveTextContent(`1 / ${separateTotal}`)
  })
})

describe('App / 曜日限定タスク', () => {
  it('開いたまま5:00をまたぐと行と分母が変わり、表示設定には常に出る', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-02-06T04:59:30+09:00'))
    render(<App />)
    const [hunt, dance] = ['guild_hunt', 'guild_dance'].map((id) =>
      getTaskLabel(DAILY_TASKS.find((task) => task.id === id)!),
    )
    const expectShown = (shown: string[]) => {
      for (const label of [hunt, dance]) {
        expect(screen.queryByTitle(label) !== null).toBe(shown.includes(label))
      }
      expect(
        screen.getByRole('progressbar', { name: 'デイリーの全体進捗' })
          .nextElementSibling,
      ).toHaveTextContent(`0 / ${DAILY_TASKS.length - 2 + shown.length}`)
    }
    const moveClockTo = (jst: string) => {
      vi.setSystemTime(new Date(jst))
      act(() => {
        vi.advanceTimersByTime(RESET_EVALUATION_INTERVAL_MS)
      })
    }

    expectShown([])
    fireEvent.click(screen.getByRole('button', { name: '設定を開く' }))
    expect(screen.getByLabelText(`${hunt} 金・土・日のみ`)).toBeChecked()
    expect(screen.getByLabelText(`${dance} 金のみ`)).toBeChecked()

    moveClockTo('2026-02-06T05:00:00+09:00')
    expectShown([hunt, dance])
    moveClockTo('2026-02-07T05:00:00+09:00')
    expectShown([hunt])
  })
})

describe('App / ステータスバナー', () => {
  it('モーダルを開かなくてもバナーが表示される', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')
    render(<App />)

    expect(screen.getByRole('alert')).toHaveTextContent(RECOVERED_MESSAGE)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
