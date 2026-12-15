type WidenMessageLeaves<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Record<string, unknown>
      ? WidenMessageLeaves<T[K]>
      : T[K]
}

export type PwaMessageCatalog = WidenMessageLeaves<typeof import('./pl').plMessages>
