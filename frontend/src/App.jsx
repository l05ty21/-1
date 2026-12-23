import { useCallback, useEffect, useState } from 'react'
import AuthPage from './pages/AuthPage.jsx'
import ChatPage from './pages/ChatPage.jsx'
import { clearAuth, getStoredUser, getToken } from './api'

export default function App() {
  const [user, setUser] = useState(() => (getToken() ? getStoredUser() : null))

  const handleLogout = useCallback(() => {
    clearAuth()
    setUser(null)
  }, [])

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  if (!user) {
    return <AuthPage onAuth={(u) => setUser(u)} />
  }

  return <ChatPage user={user} onLogout={handleLogout} onUserChange={setUser} />
}
