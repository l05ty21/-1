const TOKEN_KEY = 'deepseek_token'
const USER_KEY = 'deepseek_user'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function updateStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function authHeaders(extra = {}) {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}`, ...extra } : { ...extra }
}

/**
 * 统一请求封装：自动附带 JWT；401 时清理登录态并通知应用回到登录页。
 */
export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = authHeaders()
  const options = { method, headers, signal }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(path, options)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new Error('网络异常，请检查后端服务是否已启动')
  }

  let data = null
  const text = await response.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { detail: text }
    }
  }

  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    clearAuth()
    window.dispatchEvent(new Event('auth:expired'))
  }

  if (!response.ok) {
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d) => d.msg).join('；')
          : `请求失败（${response.status}）`
    const error = new Error(detail)
    error.status = response.status
    throw error
  }
  return data
}

/**
 * SSE 流式对话：使用 fetch + ReadableStream 解析 text/event-stream。
 * 自动处理跨 chunk 拆包、CRLF 换行与多行 data。
 */
export async function streamChat(payload, { onEvent, signal } = {}) {
  let response
  try {
    response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new Error('网络异常，无法连接后端服务')
  }

  if (response.status === 401) {
    clearAuth()
    window.dispatchEvent(new Event('auth:expired'))
    throw new Error('登录状态已失效，请重新登录')
  }

  if (!response.ok) {
    let detail = `请求失败（${response.status}）`
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string') detail = data.detail
      else if (Array.isArray(data?.detail)) detail = data.detail.map((d) => d.msg).join('；')
    } catch {
      /* ignore */
    }
    throw new Error(detail)
  }

  if (!response.body) throw new Error('当前浏览器不支持流式响应')

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  const emitFrame = (frame) => {
    if (!frame.trim()) return
    let event = 'message'
    const dataLines = []
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }
    if (!dataLines.length) return
    const raw = dataLines.join('\n')
    let data
    try {
      data = JSON.parse(raw)
    } catch {
      data = raw
    }
    onEvent?.(event, data)
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let match = buffer.match(/\r?\n\r?\n/)
      while (match) {
        const idx = match.index
        const sepLen = match[0].length
        emitFrame(buffer.slice(0, idx))
        buffer = buffer.slice(idx + sepLen)
        match = buffer.match(/\r?\n\r?\n/)
      }
    }
    buffer += decoder.decode()
    if (buffer.trim()) emitFrame(buffer)
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* ignore */
    }
  }
}

