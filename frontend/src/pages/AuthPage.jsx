import { useState } from 'react'
import { Eye, EyeOff, LoaderCircle, Lock, User, Sparkles } from 'lucide-react'
import { apiRequest, setAuth } from '../api'

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const isLogin = mode === 'login'

  const switchMode = (next) => {
    setMode(next)
    setError('')
    setConfirm('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const name = username.trim()
    if (!name) return setError('请输入用户名')
    if (name.length < 3) return setError('用户名至少需要 3 个字符')
    if (!password) return setError('请输入密码')
    if (password.length < 6) return setError('密码至少需要 6 位')
    if (!isLogin && password !== confirm) return setError('两次输入的密码不一致')

    setLoading(true)
    try {
      const path = isLogin ? '/api/auth/login' : '/api/auth/register'
      const body = isLogin
        ? { username: name, password }
        : { username: name, password }
      const data = await apiRequest(path, { method: 'POST', body })
      setAuth(data.access_token, data.user)
      onAuth(data.user)
    } catch (err) {
      setError(err.message || '操作失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-bg-orb auth-orb-1" />
      <div className="auth-bg-orb auth-orb-2" />

      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">
            <Sparkles size={24} strokeWidth={2.2} />
          </div>
          <h1>DeepSeek</h1>
          <p className="auth-subtitle">
            {isLogin ? '欢迎回来，开始你的智能对话' : '创建账号，体验深度思考与联网搜索'}
          </p>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={isLogin}
            className={isLogin ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isLogin}
            className={!isLogin ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            注册
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="auth-field">
            <span>用户名</span>
            <div className="auth-input-wrap">
              <User size={17} />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="qing输入用户名（3-32 位）"
                autoComplete="username"
                maxLength={32}
              />
            </div>
          </label>

          <label className="auth-field">
            <span>密码</span>
            <div className="auth-input-wrap">
              <Lock size={17} />
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码（至少 6 位）"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                maxLength={64}
              />
              <button
                type="button"
                className="pwd-toggle"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
              >
                {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {!isLogin && (
            <label className="auth-field">
              <span>确认密码</span>
              <div className="auth-input-wrap">
                <Lock size={17} />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="请再次输入密码"
                  autoComplete="new-password"
                  maxLength={64}
                />
              </div>
            </label>
          )}

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={18} className="spin" />
                {isLogin ? '登录中…' : '注册中…'}
              </>
            ) : isLogin ? (
              '登 录'
            ) : (
              '注 册'
            )}
          </button>
        </form>

        <div className="auth-foot">
          {isLogin ? (
            <>
              还没有账号？
              <button type="button" onClick={() => switchMode('register')}>
                立即注册
              </button>
            </>
          ) : (
            <>
              已有账号？
              <button type="button" onClick={() => switchMode('login')}>
                去登录
              </button>
            </>
          )}
        </div>
      </div>

      <div className="auth-copyright">DeepSeek 聊天页面 · React + FastAPI + MySQL</div>
    </div>
  )
}
