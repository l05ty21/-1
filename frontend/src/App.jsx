import { useEffect, useState } from 'react'

export default function App() {
  const [health, setHealth] = useState('检测中…')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d.status === 'ok' ? '后端连接正常' : '后端异常'))
      .catch(() => setHealth('后端未连接'))
  }, [])

  return (
    <div className="scaffold">
      <h1>DeepSeek 聊天页面</h1>
      <p>{health}</p>
    </div>
  )
}
