import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { onSessionEnded, onWorkspaceChange, workspaceApi, workspaceRequest, type WorkspaceApiConfig } from './workspaceApi'

const config: WorkspaceApiConfig = {
  baseUrl: 'https://api.example.test/',
  apiKey: 'global-key',
  token: 'session-token',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function lastRequest(): [string, RequestInit] {
  const fetchMock = vi.mocked(fetch)
  const call = fetchMock.mock.calls.at(-1)
  if (!call) throw new Error('No fetch request was recorded')
  return call as [string, RequestInit]
}

describe('workspaceApi', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({})))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends who is signed in, and never the server key', async () => {
    await workspaceApi.getSummary(config, 'company-7')

    const [url, init] = lastRequest()
    expect(url).toBe('https://api.example.test/workspaces/company-7/summary')
    const headers = new Headers(init.headers)
    expect(headers.get('Authorization')).toBe('Bearer session-token')
    expect(headers.get('X-API-Key')).toBeNull()
    expect(headers.get('Content-Type')).toBeNull()
  })

  it('encodes search terms and preserves the workspace path segment', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ count: 0, customers: [] }))

    await workspaceApi.listCustomers(config, 'company with spaces', '+92 3xx & friends')

    const [url] = lastRequest()
    expect(url).toBe(
      'https://api.example.test/workspaces/company%20with%20spaces/customers?q=%2B92+3xx+%26+friends',
    )
  })

  it('requires reviewer confirmation to reach the approval endpoint', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ reminder_id: 12 }))

    await workspaceApi.approveReminder(config, 'company-7', 12, {
      decision: 'approved',
      reviewer_confirmed: true,
      allow_retry_failed: true,
    })

    const [url, init] = lastRequest()
    expect(url).toBe('https://api.example.test/workspaces/company-7/reminders/12/approval')
    expect(JSON.parse(String(init.body))).toEqual({
      decision: 'approved',
      reviewer_confirmed: true,
      allow_retry_failed: true,
    })
  })

  it('defaults the workspace dispatch call to an explicit dry run', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ dry_run: true, total: 1, sent: 0, failed: 0, errors: [], results: [] }),
    )

    await workspaceApi.sendReminders(config, 'company-7', { dry_run: true })

    const [url, init] = lastRequest()
    expect(url).toBe('https://api.example.test/workspaces/company-7/reminders/send')
    expect(JSON.parse(String(init.body))).toEqual({ dry_run: true })
  })

  it('reads a streamed answer line by line, even when a line is split', async () => {
    const chunks = ['{"type":"token","te', 'xt":"Hi"}\n{"type":"done","message":{}}\n']
    const body = new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)))
        controller.close()
      },
    })
    vi.mocked(fetch).mockResolvedValueOnce(new Response(body))
    const seen: string[] = []

    await workspaceApi.askAgent(config, 'company-7', { question: 'Who is late?' }, (event) => seen.push(event.type))

    const [url, init] = lastRequest()
    expect(url).toBe('https://api.example.test/workspaces/company-7/agent/chat')
    expect(JSON.parse(String(init.body))).toEqual({ question: 'Who is late?' })
    expect(seen).toEqual(['token', 'done'])
  })

  it('says so when a streamed answer stops early', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('{"type":"token","text":"Hi"}\n'))
    await expect(workspaceApi.askAgent(config, 'company-7', { question: 'x' }, () => {})).rejects.toThrow(/connection dropped/i)
  })

  it('surfaces backend error detail as a typed ApiError', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ detail: 'Workspace resource not found' }, 404),
    )

    const error = await workspaceApi.getSummary(config, 'other-company').catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      name: 'ApiError',
      status: 404,
      detail: 'Workspace resource not found',
    })
  })

  it('returns a helpful error when the API cannot be reached', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('network down'))

    await expect(workspaceApi.me(config)).rejects.toMatchObject({ status: 0 })
  })
})

it('announces saved changes, but not reads or failures', async () => {
  const seen = vi.fn()
  const stop = onWorkspaceChange(seen)
  const config: WorkspaceApiConfig = { baseUrl: '', apiKey: '', token: 't' }
  const respond = (status: number) => vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('{}', { status })))
  respond(200)
  await workspaceRequest(config, '/x')
  expect(seen).not.toHaveBeenCalled()
  await workspaceRequest(config, '/x', { method: 'POST' })
  expect(seen).toHaveBeenCalledTimes(1)
  respond(500)
  await expect(workspaceRequest(config, '/x', { method: 'POST' })).rejects.toThrow()
  expect(seen).toHaveBeenCalledTimes(1)
  stop()
  vi.unstubAllGlobals()
})

describe('unreliable connections', () => {
  const config: WorkspaceApiConfig = { baseUrl: '', apiKey: '', token: 'tok' }
  const reply = (status: number, detail = '') => new Response(JSON.stringify({ detail }), { status })

  it('repeats a read once after a dropped connection', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('dropped')).mockResolvedValue(reply(200))
    vi.stubGlobal('fetch', fetchMock)
    await workspaceRequest(config, '/workspaces/a/due')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it('never repeats a change, and says to check it first', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('dropped'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(workspaceRequest(config, '/workspaces/a/reminders/send', { method: 'POST' })).rejects.toThrow(/Check whether it went through/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('names the field the server refused', async () => {
    const detail = [{ loc: ['body', 'company_name'], msg: 'String should have at most 160 characters' }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 422 })))
    await expect(workspaceRequest(config, '/x', { method: 'POST' })).rejects.toThrow(
      'Check the company name: string should have at most 160 characters.',
    )
    vi.unstubAllGlobals()
  })

  it('reports an ended session, but not a wrong access key', async () => {
    const ended = vi.fn()
    const stop = onSessionEnded(ended)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reply(401, 'Invalid or missing X-API-Key header.')).mockResolvedValueOnce(reply(401, 'Invalid or expired session token.')))
    await expect(workspaceRequest(config, '/x')).rejects.toThrow()
    expect(ended).not.toHaveBeenCalled()
    await expect(workspaceRequest(config, '/x')).rejects.toThrow()
    expect(ended).toHaveBeenCalledWith('tok')
    stop()
    vi.unstubAllGlobals()
  })
})
