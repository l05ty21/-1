import { useEffect, useRef, useState } from 'react'
import { Check, Copy, RefreshCw, Sparkles } from 'lucide-react'
import Markdown from './Markdown.jsx'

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

          return (
            <div key={msg.id ?? `a-${index}`} className="msg-row assistant">
              <div className="assistant-head">
                <span className="assistant-avatar">
                  <Sparkles size={15} />
                </span>
                <span className="assistant-name">DeepSeek</span>
              </div>

              {!msg.content && msg.streaming && !msg.reasoning && (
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
