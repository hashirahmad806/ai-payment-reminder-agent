import { useCallback, useEffect, useState } from 'react'

interface AsyncState<T> {
  source: unknown
  data: T | null
  error: string | null
}

export function errorText(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

/**
 * Runs a memoized loader and re-runs it on `reload()`. A reload keeps showing the
 * previous data; a new loader (other workspace, other filter) starts from empty.
 */
export function useAsyncData<T>(load: () => Promise<T>, fallbackError: string) {
  const [state, setState] = useState<AsyncState<T>>({ source: null, data: null, error: null })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    load().then(
      (data) => {
        if (active) setState({ source: load, data, error: null })
      },
      (caught: unknown) => {
        if (!active) return
        setState((previous) => ({
          source: load,
          data: previous.source === load ? previous.data : null,
          error: errorText(caught, fallbackError),
        }))
      },
    )
    return () => {
      active = false
    }
  }, [load, version, fallbackError])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const settled = state.source === load

  return {
    data: settled ? state.data : null,
    error: settled ? state.error : null,
    loading: !settled,
    reload,
  }
}
