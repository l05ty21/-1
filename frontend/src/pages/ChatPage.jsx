export default function ChatPage({ user, onLogout }) {
  return (
    <div className="chat-placeholder">
      <h2>欢迎，{user?.username}</h2>
      <p>聊天功能开发中…</p>
      <button type="button" onClick={onLogout}>
        退出登录
      </button>
    </div>
  )
}
