import { useEffect, useRef } from 'react'
import { ArrowUp, ChevronDown, Globe, Lightbulb, Square } from 'lucide-react'

export const MODELS = [
  { id: 'flash', label: 'DeepSeek-V4.1-Flash' },
  { id: 'pro', label: 'DeepSeek-V4 Pro' },
]

export default function Composer({
  input,
  setInput,
  onSend,
  isStreaming,
  onStop,
  thinking,
  setThinking,
  search,
  setSearch,
  model,
  setModel,
}) {
  const textareaRef = useRef(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [input])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (!isStreaming && input.trim()) onSend()
    }
  }

  const canSend = input.trim().length > 0 && !isStreaming

  return (
    <div className="composer-wrap">
      <div className="composer">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="给 DeepSeek 发送消息"
          rows={1}
          maxLength={8000}
          aria-label="消息输入框"
        />
        <div className="composer-bar">
          <div className="composer-toggles">
            <button
              type="button"
              className={`toggle-pill${thinking ? ' active' : ''}`}
              onClick={() => setThinking((v) => !v)}
              aria-pressed={thinking}
            >
              <Lightbulb size={15} />
              深度思考
            </button>
            <button
              type="button"
              className={`toggle-pill${search ? ' active' : ''}`}
              onClick={() => setSearch((v) => !v)}
              aria-pressed={search}
            >
              <Globe size={15} />
              联网搜索
            </button>
          </div>

          <div className="composer-right">
            <div className="model-select-wrap">
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                aria-label="选择模型"
              >
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="model-chevron" />
            </div>

            {isStreaming ? (
              <button
                type="button"
                className="send-btn stop"
                onClick={onStop}
                aria-label="停止生成"
                title="停止生成"
              >
                <Square size={13} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                className="send-btn"
                onClick={() => onSend()}
                disabled={!canSend}
                aria-label="发送消息"
                title="发送"
              >
                <ArrowUp size={19} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="composer-hint">内容由 AI 生成，请仔细甄别</div>
    </div>
  )
}
