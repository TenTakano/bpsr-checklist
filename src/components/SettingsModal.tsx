import { useEffect, useRef } from 'react'
import type { TaskCategory } from '../data/taskLookup'
import { CharacterManager } from './CharacterManager'
import { CustomTaskManager } from './CustomTaskManager'
import { ExportImportPanel } from './ExportImportPanel'
import { Modal } from './Modal'
import { TaskVisibility } from './TaskVisibility'

interface SettingsModalProps {
  onClose: () => void
  initialFocusSection?: TaskCategory | null
}

export function SettingsModal({
  onClose,
  initialFocusSection = null,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (initialFocusSection !== null) {
      const sectionHeading = dialogRef.current?.querySelector<HTMLElement>(
        `#task-visibility-section-${initialFocusSection}`,
      )
      sectionHeading?.scrollIntoView()
      sectionHeading?.focus()
      return
    }

    const nameInput = dialogRef.current?.querySelector<HTMLInputElement>(
      '#new-character-name',
    )
    nameInput?.focus()
  }, [initialFocusSection])

  return (
    <Modal title="設定" onClose={onClose} dialogRef={dialogRef}>
      <CharacterManager />
      <CustomTaskManager />
      <TaskVisibility />
      <ExportImportPanel />
    </Modal>
  )
}
