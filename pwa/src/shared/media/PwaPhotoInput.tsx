import type { ChangeEvent, RefObject } from 'react'

export function PwaPhotoInput({
  inputRef,
  testId,
  onFileSelected,
  disabled = false,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  testId: string
  onFileSelected: (file: File) => void | Promise<void>
  disabled?: boolean
}) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    if (!file) {
      return
    }

    event.currentTarget.value = ''
    void onFileSelected(file)
  }

  return (
    <input
      ref={inputRef}
      data-testid={testId}
      type="file"
      accept="image/*"
      className="hidden"
      disabled={disabled}
      onChange={handleChange}
    />
  )
}
