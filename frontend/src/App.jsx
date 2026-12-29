import './App.css'
import {
  BrowserRouter as Router,
  Routes,
  Route,
} from "react-router-dom";
import LandingPage from './pages/LandingPage'
import Login from './components/auth/Login'
import Signup from './components/auth/Signup'
import AuthLayout from './components/auth/AuthLayout'
import AuthCallback from './components/auth/AuthCallback'
import Dashboard from './pages/Dashboard'
import Trackers from './pages/Trackers'
import Chat from './pages/Chat'
import Library from './pages/Library'
import Notifications from './pages/Notifications'
import Preferences from './pages/Preferences'
import Intelligence from './pages/Intelligence'
import AdminDashboard from './pages/AdminDashboard'
import Terms from './pages/Terms'
import Privacy from './pages/Privacy'
import Contact from './pages/Contact'
import ErrPage from './pages/ErrPage.jsx'
import { ProtectedRoute, PublicRoute } from './components/ProtectedRoute';
import ToastContainer from './components/ui/ToastContainer';

function App() {
  return (
    <Router>
      <ToastContainer />
      <Routes>
        {/* Landing Page */}
        <Route path="/" element={<LandingPage />} />
        
        {/* Auth routes wrapped in AuthLayout and PublicRoute */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/signup" element={<PublicRoute><Signup /></PublicRoute>} />
        </Route>
        
        {/* OAuth Callback */}
        <Route path="/auth/callback" element={<AuthCallback />} />
        
        {/* Dashboard - Protected */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        
        {/* Trackers - Protected */}
        <Route path="/trackers" element={<ProtectedRoute><Trackers /></ProtectedRoute>} />
        
        {/* Chat - Protected */}
        <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
        
        {/* Library - Protected */}
        <Route path="/library" element={<ProtectedRoute><Library /></ProtectedRoute>} />
        
        {/* Notifications - Protected */}
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />

        {/* Preferences - Protected */}
        <Route path="/preferences" element={<ProtectedRoute><Preferences /></ProtectedRoute>} />

        {/* AI Price Intelligence - Protected */}
        <Route path="/intelligence" element={<ProtectedRoute><Intelligence /></ProtectedRoute>} />

        {/* Admin Monitoring - Protected (backend enforces ADMIN role) */}
        <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
        
        {/* Legal Pages */}
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/contact" element={<Contact />} />
        
        {/* 404 Error page */}
        <Route path="*" element={<ErrPage />} />
      </Routes>
    </Router>
  )
}

export default App
