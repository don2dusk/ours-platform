import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Plus, ChevronDown } from 'lucide-react'
import { useAuthStore } from '../../contexts/authStore'
import { authApi } from '../../api/auth'
import { SubmitStoryModal } from '../stories/SubmitStoryModal'
import styles from './Navbar.module.css'

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const [showSubmitModal, setShowSubmitModal] = useState(false)
  const { user, isAuthenticated, logout } = useAuthStore()
  const navigate = useNavigate()
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleLogout = async () => {
    try { await authApi.logout() } catch { /* best-effort */ }
    logout()
    navigate('/')
    setShowDropdown(false)
  }

  const initials = user?.fullName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '?'

  return (
    <>
      <nav className={`${styles.navbar} ${scrolled ? styles.scrolled : ''}`}>
        <Link to="/" className={styles.logo}>
          <span className={styles.logoMark}>O</span>
          <span className={styles.logoText}>OURS</span>
        </Link>

        {isAuthenticated() && (
          <button className={styles.btnGold} onClick={() => setShowSubmitModal(true)}>
            <Plus size={14} />
            New Story
          </button>
        )}

        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Find Stories, Topics, or Researchers"
          />
        </div>

        <div className={styles.right}>
          {isAuthenticated() && (user?.role === 'admin' || user?.role === 'facilitator') && (
            <Link to="/admin" className={styles.adminLink}>Admin</Link>
          )}
          {isAuthenticated() ? (
            <div className={styles.avatarWrap} ref={dropdownRef}>
              <button
                className={styles.avatarBtn}
                onClick={() => setShowDropdown(v => !v)}
                aria-label="Account menu"
              >
                {initials}
                <ChevronDown size={12} />
              </button>
              {showDropdown && (
                <div className={styles.dropdown}>
                  <Link to="/dashboard" className={styles.dropdownItem} onClick={() => setShowDropdown(false)}>
                    Dashboard
                  </Link>
                  {(user?.role === 'admin' || user?.role === 'facilitator') && (
                    <Link to="/admin" className={styles.dropdownItem} onClick={() => setShowDropdown(false)}>
                      Admin Panel
                    </Link>
                  )}
                  <button className={`${styles.dropdownItem} ${styles.danger}`} onClick={handleLogout}>
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to="/login"><button className={styles.btnGhost}>Sign in</button></Link>
              <Link to="/register"><button className={styles.btnGold}>Sign up</button></Link>
            </>
          )}
        </div>
      </nav>

      {showSubmitModal && (
        <SubmitStoryModal onClose={() => setShowSubmitModal(false)} />
      )}
    </>
  )
}
