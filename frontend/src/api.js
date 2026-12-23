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
