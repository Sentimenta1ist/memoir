import { useEffect } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import client from './api/client'
import { useAuthStore } from './store/authStore'
import ProtectedRoute from './components/ProtectedRoute'
import Toast from './components/Toast'
import LoginPage from './pages/LoginPage'
import HomePage from './pages/HomePage'
import WritePage from './pages/WritePage'
import ReadPage from './pages/ReadPage'
import TodayPage from './pages/TodayPage'
import EmotionsPage from './pages/EmotionsPage'
import ThoughtsPage from './pages/ThoughtsPage'
import EmotionFormPage from './pages/EmotionFormPage'

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <TodayPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/log',
    element: (
      <ProtectedRoute>
        <HomePage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/thoughts',
    element: (
      <ProtectedRoute>
        <ThoughtsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/emotions',
    element: (
      <ProtectedRoute>
        <EmotionsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/emotions/new',
    element: (
      <ProtectedRoute>
        <EmotionFormPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/emotions/:id',
    element: (
      <ProtectedRoute>
        <EmotionFormPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/write',
    element: (
      <ProtectedRoute>
        <WritePage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/write/:id',
    element: (
      <ProtectedRoute>
        <WritePage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/entry/:id',
    element: (
      <ProtectedRoute>
        <ReadPage />
      </ProtectedRoute>
    ),
  },
])

export default function App() {
  const { accessToken, setUser, clear } = useAuthStore()

  useEffect(() => {
    if (!accessToken) return
    client
      .get('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => clear())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <RouterProvider router={router} />
      <Toast />
    </>
  )
}
