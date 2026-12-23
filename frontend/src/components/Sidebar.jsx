import { useEffect, useRef, useState } from 'react'
import {
  Check,
  LogOut,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'

export default function Sidebar({
  user,
  sessions,
  activeId,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onLogout,
  balanceText,
  onChangeApiKey,
}) {
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (editingId !== null) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editingId])

  const startRename = (e, session) => {
    e.stopPropagation()
    setEditingId(session.id)
    setDraft(session.title)
  }

  const cancelRename = () => {
    setEditingId(null)
    setDraft('')
  }

  const commitRename = async (session) => {
    const title = draft.trim()
    if (!title || title === session.title) {
      cancelRename()
      return
    }
    await onRename(session.id, title)
    cancelRename()
  }

  const handleDelete = async (e, session) => {
    e.stopPropagation()
    if (!window.confirm(`确定删除会话「${session.title}」吗？删除后无法恢复。`)) return
    await onDelete(session.id)
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <button type="button" className="new-chat-btn" onClick={onNew}>
          <Plus size={18} strokeWidth={2.2} />
          <span>新建对话</span>
        </button>
      </div>

      <nav className="session-list" aria-label="会话列表">
        {sessions.length === 0 && (
          <div className="session-empty">暂无会话，点击上方「新建对话」开始</div>
        )}
        {sessions.map((session) => {
          const isActive = session.id === activeId
          const isEditing = editingId === session.id
          return (
            <div
              key={session.id}
              className={`session-item${isActive ? ' active' : ''}${isEditing ? ' editing' : ''}`}
              onClick={() => !isEditing && onSelect(session.id)}
              title={session.title}
            >
              <MessageSquareText size={15} className="session-icon" />
              {isEditing ? (
                <div className="session-rename" onClick={(e) => e.stopPropagation()}>
                  <input
                    ref={inputRef}
                    value={draft}
                    maxLength={100}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(session)
                      if (e.key === 'Escape') cancelRename()
                    }}
                  />
                  <button
                    type="button"
                    aria-label="确认重命名"
                    onClick={() => commitRename(session)}
                  >
                    <Check size={15} />
                  </button>
                  <button type="button" aria-label="取消重命名" onClick={cancelRename}>
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <>
                  <span className="session-title">{session.title}</span>
                  <span className="session-actions">
                    <button
                      type="button"
                      aria-label="重命名会话"
                      title="重命名"
                      onClick={(e) => startRename(e, session)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="删除会话"
                      title="删除"
                      className="danger"
                      onClick={(e) => handleDelete(e, session)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </>
              )}
            </div>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="account-row">
          <span className="avatar">{user?.username?.slice(0, 1)?.toUpperCase() || 'U'}</span>
          <span className="account-name">{user?.username}</span>
          <button
            type="button"
            className="logout-btn"
            onClick={onLogout}
            title="退出登录"
            aria-label="退出登录"
          >
            <LogOut size={16} />
          </button>
        </div>
        <div className="balance-text">{balanceText}</div>
        <button type="button" className="api-key-btn" onClick={onChangeApiKey}>
          更换 API Key
        </button>
      </div>
    </aside>
  )
}
