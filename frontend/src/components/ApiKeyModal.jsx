import { useState } from 'react'
import { Eye, EyeOff, KeyRound, LoaderCircle, X } from 'lucide-react'
import { apiRequest } from '../api'

export default function ApiKeyModal({ user, onClose, onSaved }) {
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const save = async (clear = false) => {
    setError('')
    const key = clear ? '' : value.trim()
    if (!clear && !key) {
      setError('请输入 API Key，或点击「清除 Key」回到演示模式')
      return
    }
    if (!clear && key.length < 8) {
      setError('API Key 格式不正确，长度过短')
      return
    }
    setLoading(true)
    try {
      const data = await apiRequest('/api/user/api-key', {
        method: 'PUT',
        body: { api_key: key },
      })
      onSaved(data)
      onClose()
    } catch (err) {
      setError(err.message || '保存失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="更换 API Key">
        <div className="modal-head">
          <div className="modal-title">
            <span className="modal-icon">
              <KeyRound size={18} />
            </span>
            <div>
              <h3>更换 API Key</h3>
              <p>API Key 仅保存在当前账号下，用于调用 DeepSeek（或兼容网关）模型。</p>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="modal-status">
          当前状态：
          {user?.has_api_key ? (
            <span className="status-badge ok">已配置 API Key</span>
          ) : (
            <span className="status-badge demo">未配置（演示模式）</span>
          )}
        </div>

        <div className="modal-field">
          <div className="auth-input-wrap">
            <KeyRound size={16} />
            <input
              type={show ? 'text' : 'password'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="请输入新的 API Key，例如 sk-xxxxxxxx"
              autoFocus
              maxLength={255}
              onKeyDown={(e) => e.key === 'Enter' && save(false)}
            />
            <button
              type="button"
              className="pwd-toggle"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? '隐藏 Key' : '显示 Key'}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="modal-tip">
            保存后立即生效。留空保存或点击「清除 Key」将清除已保存的 Key 并回到内置演示模式。
          </p>
        </div>

        {error && <div className="auth-error">{error}</div>}

        <div className="modal-actions">
          {user?.has_api_key && (
            <button
              type="button"
              className="btn-ghost danger-text"
              onClick={() => save(true)}
              disabled={loading}
            >
              清除 Key
            </button>
          )}
          <span className="modal-spacer" />
          <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>
            取消
          </button>
          <button type="button" className="btn-primary" onClick={() => save(false)} disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : null}
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
