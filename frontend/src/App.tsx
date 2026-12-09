import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { getStoredUser, setStoredUser } from './api/authService'
import { AuthPage } from './components/auth/AuthPage'
import { AppShell } from './components/layout/AppShell'
import { AddItemPage } from './pages/AddItemPage'
import { CommunityPage } from './pages/CommunityPage'
import { DashboardPage } from './pages/DashboardPage'
import { ProfileSettingsPage } from './pages/ProfileSettingsPage'
import type { AuthUser } from './types'

export function App() {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser())

  const handleAuthenticated = (authenticatedUser: AuthUser) => {
    setStoredUser(authenticatedUser)
    setUser(authenticatedUser)
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/add" element={<AddItemPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/profile" element={<ProfileSettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App