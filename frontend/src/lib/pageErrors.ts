/** True when a page's code could not be downloaded, which happens after a new release or on a dropped connection. */
export function isOutdatedPageError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message)
  )
}
