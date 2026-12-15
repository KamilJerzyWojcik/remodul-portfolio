export type PwaCameraPrompt = {
  progressLabel?: string
  primaryLabel: string
  contextLabel?: string
  accessibleDescription?: string
}

function joinPromptParts(parts: Array<string | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' ')
}

export function formatPwaCameraPrompt(prompt: PwaCameraPrompt) {
  return prompt.accessibleDescription?.trim() || joinPromptParts([prompt.progressLabel, prompt.primaryLabel])
}
