import { useCallback, useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import Sidebar from '../components/Sidebar.jsx'
import { apiRequest } from '../api'

export default function ChatPage({ user, onLogout }) {
  const [sessions, setSessions] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [notice, setNotice] = useState('')

  const loadSessions = useCallback(async () => {
    try {
      const data = await apiRequest('/api/sessions')
      setSessions(data)
    } catch (err) {
      setNotice(err.message)
    }
  }, [])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  const activeSession = sessions.find((s) => s.id === activeId) || null

  const handleNew = () => {
    setActiveId(null)
    setNotice('')
  }

  const handleSelect = (id) => {
    setActiveId(id)
    setNotice('')
  }

  const handleRename = async (id, title) => {
    try {
      const updated = await apiRequest(`/api/sessions/${id}`, {
        method: 'PATCH',
        body: { title },
      })
      setSessions((list) =>
        list.map((s) => (s.id === id ? updated : s)).sort((a, b) =>
          b.updated_at.localeCompare(a.updated_at),
        ),
      )
    } catch (err) {
      window.alert(err.message)
    }
  }

  const handleDelete = async (id) => {
    try {
      await apiRequest(`/api/sessions/${id}`, { method: 'DELETE' })
      setSessions((list) => list.filter((s) => s.id !== id))
      if (activeId === id) setActiveId(null)
    } catch (err) {
      window.alert(err.message)
    }
  }

  return (
    <div className="chat-layout">
      <Sidebar
        user={user}
        sessions={sessions}
        activeId={activeId}
        onSelect={handleSelect}
        onNew={handleNew}
        onRename={handleRename}
        onDelete={handleDelete}
        onLogout={onLogout}
        balanceText="余额: CNY --"
        onChangeApiKey={() => {}}
      />

      <main className="chat-main">
        {activeSession ? (
          <div className="session-placeholder">
            <h2>{activeSession.title}</h2>
            <p>当前会话的消息区域将在流式对话功能中接入。</p>
          </div>
        ) : (
          <div className="welcome">
            <div className="welcome-logo">
              <Sparkles size={28} />
            </div>
            <h1>我是 DeepSeek，很高兴见到你！</h1>
            <p>我可以帮你解答问题、写作、翻译、编程，试试开启深度思考或联网搜索。</p>
            {notice && <div className="welcome-notice">{notice}</div>}
          </div>
        )}
      </main>
    </div>
  )
}
