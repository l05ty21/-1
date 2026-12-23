import { useCallback, useEffect, useRef, useState } from 'react'
import { Globe, Lightbulb, MessageSquareText, Sparkles, X } from 'lucide-react'
import Sidebar from '../components/Sidebar.jsx'
import MessageList from '../components/MessageList.jsx'
import Composer from '../components/Composer.jsx'
import ApiKeyModal from '../components/ApiKeyModal.jsx'
import { apiRequest, streamChat, updateStoredUser } from '../api'

const SUGGESTIONS = [
  {
    title: '帮我规划昆明三天旅游',
    desc: '包含行程、美食与交通建议',
    thinking: true,
    search: true,
    icon: 'travel',
  },
  {
    title: '用 Python 写一个快速排序',
    desc: '带注释与复杂度分析',
    thinking: false,
    search: false,
    icon: 'code',
  },
  {
    title: '解释什么是 SSE 流式输出',
    desc: '结合前后端实现说明',
    thinking: true,
    search: false,
    icon: 'think',
  },
  {
    title: '国产大模型最近有哪些进展？',
    desc: '开启联网搜索获取最新资讯',
    thinking: false,
    search: true,
    icon: 'search',
  },
]

export default function ChatPage({ user, onLogout, onUserChange }) {
  const [sessions, setSessions] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [model, setModel] = useState('flash')
  const [thinking, setThinking] = useState(false)
  const [search, setSearch] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [notice, setNotice] = useState('')
  const [balance, setBalance] = useState(null)
  const [apiKeyOpen, setApiKeyOpen] = useState(false)

  const abortRef = useRef(null)
  const streamTokenRef = useRef(0)
  const loadingRef = useRef(false)
  const activeIdRef = useRef(null)
  const bottomRef = useRef(null)

  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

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

  const loadBalance = useCallback(async () => {
    try {
      const data = await apiRequest('/api/user/balance')
      setBalance(data)
    } catch {
      setBalance(null)
    }
  }, [])

  useEffect(() => {
    loadBalance()
  }, [loadBalance])

  const handleApiKeySaved = (data) => {
    const updated = { ...user, has_api_key: data.has_api_key }
    updateStoredUser(updated)
    onUserChange?.(updated)
    loadBalance()
    setNotice(data.has_api_key ? 'API Key 已保存，后续对话将使用新的 Key' : 'API Key 已清除，已回到演示模式')
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  const stopStreaming = () => {
    abortRef.current?.abort()
  }

  const handleNew = () => {
    if (isStreaming) {
      abortRef.current?.abort()
      setIsStreaming(false)
      loadingRef.current = false
    }
    streamTokenRef.current += 1
    setActiveId(null)
    activeIdRef.current = null
    setMessages([])
    setNotice('')
    setInput('')
  }

  const handleSelect = async (id) => {
    if (id === activeIdRef.current && !isStreaming) return
    if (isStreaming) {
      abortRef.current?.abort()
      setIsStreaming(false)
      loadingRef.current = false
    }
    const token = ++streamTokenRef.current
    setActiveId(id)
    activeIdRef.current = id
    setMessages([])
    setNotice('')
    try {
      const data = await apiRequest(`/api/sessions/${id}/messages`)
      if (token !== streamTokenRef.current) return
      setMessages(data)
    } catch (err) {
      if (token === streamTokenRef.current) setNotice(err.message)
    }
  }

  const handleRename = async (id, title) => {
    try {
      const updated = await apiRequest(`/api/sessions/${id}`, {
        method: 'PATCH',
        body: { title },
      })
      setSessions((list) =>
        list
          .map((s) => (s.id === id ? updated : s))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
      )
    } catch (err) {
      window.alert(err.message)
    }
  }

  const handleDelete = async (id) => {
    try {
      await apiRequest(`/api/sessions/${id}`, { method: 'DELETE' })
      setSessions((list) => list.filter((s) => s.id !== id))
      if (activeIdRef.current === id) {
        abortRef.current?.abort()
        setIsStreaming(false)
        loadingRef.current = false
        streamTokenRef.current += 1
        setActiveId(null)
        activeIdRef.current = null
        setMessages([])
      }
    } catch (err) {
      window.alert(err.message)
    }
  }

  const startStream = async (text, opts = {}) => {
    const content = (text ?? '').trim()
    if (!content || loadingRef.current) return

    const useThinking = opts.thinking ?? thinking
    const useSearch = opts.search ?? search
    const useModel = opts.model ?? model
    const regenerate = Boolean(opts.regenerate)

    setInput('')
    setNotice('')

    const token = ++streamTokenRef.current
    const tempId = `tmp-${Date.now()}`
    const assistantMsg = {
      id: tempId,
      role: 'assistant',
      content: '',
      reasoning: '',
      search_results: null,
      searching: useSearch,
      model: useModel,
      thinking_enabled: useThinking,
      search_enabled: useSearch,
      streaming: true,
      error: null,
    }

    setMessages((prev) => {
      const next = [...prev]
      if (!regenerate) {
        next.push({
          id: `u-${tempId}`,
          role: 'user',
          content,
          model: useModel,
          thinking_enabled: useThinking,
          search_enabled: useSearch,
        })
      }
      next.push(assistantMsg)
      return next
    })

    setIsStreaming(true)
    loadingRef.current = true
    const controller = new AbortController()
    abortRef.current = controller

    const updateAssistant = (updater) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId || m.tempId === tempId ? { ...m, ...updater(m) } : m,
        ),
      )

    let reasoningStart = null
    let finalId = tempId
    let hasError = false

    try {
      await streamChat(
        {
          session_id: activeIdRef.current,
          message: content,
          model: useModel,
          thinking: useThinking,
          search: useSearch,
          regenerate,
        },
        {
          signal: controller.signal,
          onEvent: (event, data) => {
            if (token !== streamTokenRef.current) return
            if (event === 'session') {
              activeIdRef.current = data.session_id
              setActiveId(data.session_id)
              if (data.title) {
                setSessions((prev) => {
                  const exists = prev.some((s) => s.id === data.session_id)
                  if (exists) {
                    return prev.map((s) =>
                      s.id === data.session_id ? { ...s, title: data.title } : s,
                    )
                  }
                  return [
                    {
                      id: data.session_id,
                      title: data.title,
                      model: useModel,
                      created_at: new Date().toISOString(),
                      updated_at: new Date().toISOString(),
                    },
                    ...prev,
                  ]
                })
              }
            } else if (event === 'search') {
              if (data.status === 'start') {
                updateAssistant(() => ({ searching: true, search_results: null }))
              } else if (data.status === 'done') {
                updateAssistant(() => ({
                  searching: false,
                  search_results: data.results || [],
                }))
              }
            } else if (event === 'reasoning') {
              if (reasoningStart === null) reasoningStart = Date.now()
              updateAssistant((m) => ({ reasoning: (m.reasoning || '') + data.delta }))
            } else if (event === 'content') {
              updateAssistant((m) => ({ content: (m.content || '') + data.delta }))
            } else if (event === 'error') {
              hasError = true
              updateAssistant(() => ({ error: data.message }))
              setNotice(data.message)
            } else if (event === 'done') {
              if (data.message_id) finalId = data.message_id
              const seconds = reasoningStart
                ? Math.max(1, Math.round((Date.now() - reasoningStart) / 1000))
                : null
              updateAssistant((m) => ({
                id: data.message_id ?? m.id,
                streaming: false,
                searching: false,
                reasoning_seconds: m.reasoning_seconds ?? seconds,
              }))
            }
          },
        },
      )
    } catch (err) {
      if (token !== streamTokenRef.current) return
      if (err?.name === 'AbortError') {
        updateAssistant(() => ({ streaming: false, searching: false, aborted: true }))
      } else {
        hasError = true
        updateAssistant(() => ({
          streaming: false,
          searching: false,
          error: err.message || '发送失败',
        }))
        setNotice(err.message || '发送失败')
      }
    } finally {
      if (token === streamTokenRef.current) {
        loadingRef.current = false
        setIsStreaming(false)
        abortRef.current = null
        setMessages((prev) =>
          prev.map((m) =>
            m.streaming
              ? {
                  ...m,
                  id: finalId !== tempId ? finalId : m.id,
                  streaming: false,
                  searching: false,
                }
              : m,
          ),
        )
        if (!hasError || finalId !== tempId) loadSessions()
      }
    }
  }

  const handleRegenerate = () => {
    if (isStreaming) return
    const last = messages[messages.length - 1]
    if (!last || last.role !== 'assistant') return
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (!lastUser) return
    setMessages((prev) => prev.slice(0, -1))
    startStream(lastUser.content, {
      regenerate: true,
      thinking: lastUser.thinking_enabled ?? thinking,
      search: lastUser.search_enabled ?? search,
      model: lastUser.model ?? model,
    })
  }

  const handleSuggestion = (item) => {
    setThinking(item.thinking)
    setSearch(item.search)
    startStream(item.title, { thinking: item.thinking, search: item.search })
  }

  const iconFor = (item) => {
    if (item.icon === 'travel') return <MessageSquareText size={16} />
    if (item.icon === 'think') return <Lightbulb size={16} />
    if (item.icon === 'search') return <Globe size={16} />
    return <Sparkles size={16} />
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
        balanceText={
          balance
            ? balance.demo
              ? '余额: 演示模式'
              : `余额: ${balance.balance}`
            : '余额: 获取中…'
        }
        onChangeApiKey={() => setApiKeyOpen(true)}
      />

      <main className="chat-main">
        {messages.length === 0 ? (
          <div className="welcome">
            <div className="welcome-logo">
              <Sparkles size={28} />
            </div>
            <h1>我是 DeepSeek，很高兴见到你！</h1>
            <p>我可以帮你解答问题、写作、翻译、编程，试试开启深度思考或联网搜索。</p>
            <div className="suggestions">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  className="suggestion-card"
                  onClick={() => handleSuggestion(item)}
                >
                  <span className="suggestion-icon">{iconFor(item)}</span>
                  <span className="suggestion-text">
                    <strong>{item.title}</strong>
                    <small>{item.desc}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <MessageList
            messages={messages}
            isStreaming={isStreaming}
            onRegenerate={handleRegenerate}
            bottomRef={bottomRef}
          />
        )}

        <Composer
          input={input}
          setInput={setInput}
          onSend={() => startStream(input)}
          isStreaming={isStreaming}
          onStop={stopStreaming}
          thinking={thinking}
          setThinking={setThinking}
          search={search}
          setSearch={setSearch}
          model={model}
          setModel={setModel}
        />

        {notice && (
          <div className="toast" role="alert">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} aria-label="关闭提示">
              <X size={15} />
            </button>
          </div>
        )}
      </main>

      {apiKeyOpen && (
        <ApiKeyModal
          user={user}
          onClose={() => setApiKeyOpen(false)}
          onSaved={handleApiKeySaved}
        />
      )}
    </div>
  )
}
