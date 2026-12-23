import { useState } from 'react'
import {
  Brain,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  LoaderCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import Markdown from './Markdown.jsx'

const MODEL_LABELS = {
  flash: 'DeepSeek-V4.1-Flash',
  pro: 'DeepSeek-V4 Pro',
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function ThinkingPanel({ content, streaming, seconds }) {
  const [open, setOpen] = useState(true)
  let title = '已深度思考'
  if (streaming) title = content ? '正在深度思考…' : '开始深度思考…'
  else if (seconds) title = `已深度思考（用时 ${seconds} 秒）`

  return (
    <div className="thinking-panel">
      <button type="button" className="thinking-head" onClick={() => setOpen((v) => !v)}>
        <Brain size={15} />
        <span>{title}</span>
        <ChevronDown size={15} className={`panel-chevron${open ? ' open' : ''}`} />
      </button>
      {open && (
        <div className="thinking-body">
          {content || '正在分析问题…'}
          {streaming && <span className="stream-caret" />}
        </div>
      )}
    </div>
  )
}

function SearchPanel({ searching, results }) {
  const [open, setOpen] = useState(true)
  const list = results || []
  const demoLinks = list.length > 0 && list.every((item) => item.source === 'demo')
  let title = '联网搜索已完成'
  if (searching) title = '正在联网搜索…'
  else if (demoLinks) title = '搜索暂不可用，提供搜索入口（未检索到网页）'
  else if (list.length) title = `已搜索到 ${list.length} 篇相关资料`
  else title = '联网搜索已完成（未找到相关资料）'

  return (
    <div className="search-panel">
      <button
        type="button"
        className="search-head"
        onClick={() => setOpen((v) => !v)}
        disabled={searching}
      >
        {searching ? (
          <LoaderCircle size={15} className="spin" />
        ) : (
          <Globe size={15} />
        )}
        <span>{title}</span>
        {!searching && (
          <ChevronDown size={15} className={`panel-chevron${open ? ' open' : ''}`} />
        )}
      </button>
      {open && list.length > 0 && (
        <div className="search-results">
          {list.map((item, index) => (
            <a
              key={item.url || index}
              className="search-result"
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              <span className="search-index">{index + 1}</span>
              <span className="search-info">
                <span className="search-title">{item.title || item.url}</span>
                <span className="search-meta">
                  {domainOf(item.url)}
                  {item.snippet ? ` · ${item.snippet}` : ''}
                </span>
              </span>
              <ExternalLink size={13} className="search-ext" />
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function MessageActions({ content, onRegenerate, showRegenerate, disabled }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* ignore */
    }
  }
  return (
    <div className="msg-actions">
      <button type="button" onClick={handleCopy}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? '已复制' : '复制'}
      </button>
      {showRegenerate && (
        <button type="button" onClick={onRegenerate} disabled={disabled}>
          <RefreshCw size={14} />
          重新生成
        </button>
      )}
    </div>
  )
}

export default function MessageList({
  messages,
  isStreaming,
  onRegenerate,
  bottomRef,
}) {
  return (
    <div className="message-scroll">
      <div className="message-inner">
        {messages.map((msg, index) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id ?? `u-${index}`} className="msg-row user">
                <div className="user-bubble">{msg.content}</div>
              </div>
            )
          }

          const isLastAssistant =
            index === messages.length - 1 && msg.role === 'assistant'
          const showCaret = msg.streaming && !msg.error
          const showThinking =
            Boolean(msg.reasoning) || (msg.thinking_enabled && msg.streaming)
          const showSearch =
            msg.search_enabled && (msg.searching || msg.search_results !== null && msg.search_results !== undefined)
          const showTyping = msg.streaming && !msg.content && !msg.reasoning

          return (
            <div key={msg.id ?? `a-${index}`} className="msg-row assistant">
              <div className="assistant-head">
                <span className="assistant-avatar">
                  <Sparkles size={15} />
                </span>
                <span className="assistant-name">DeepSeek</span>
                {msg.model && (
                  <span className="model-badge">
                    {MODEL_LABELS[msg.model] || msg.model}
                  </span>
                )}
                {msg.aborted && <span className="aborted-badge">已停止生成</span>}
              </div>

              {showSearch && (
                <SearchPanel
                  searching={Boolean(msg.searching)}
                  results={msg.search_results}
                />
              )}

              {showThinking && (
                <ThinkingPanel
                  content={msg.reasoning}
                  streaming={Boolean(msg.streaming)}
                  seconds={msg.reasoning_seconds}
                />
              )}

              {showTyping && (
                <div className="typing-indicator">
                  <span />
                  <span />
                  <span />
                </div>
              )}

              {msg.content && (
                <div className="assistant-content">
                  <Markdown content={msg.content} />
                  {showCaret && <span className="stream-caret" />}
                </div>
              )}

              {msg.error && <div className="msg-error">{msg.error}</div>}

              {!msg.streaming && msg.content && (
                <MessageActions
                  content={msg.content}
                  onRegenerate={onRegenerate}
                  showRegenerate={isLastAssistant}
                  disabled={isStreaming}
                />
              )}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
