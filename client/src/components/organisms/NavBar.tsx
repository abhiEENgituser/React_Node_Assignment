import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { User, UserRole } from '../../types/auth.types';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { NotificationBell } from './NotificationBell';

interface NavBarProps {
  user: User | null;
  onLogout: () => void;
}

const ROLE_LINKS: Record<UserRole, Array<{ to: string; label: string }>> = {
  Employee: [
    { to: '/', label: 'Dashboard' },
    { to: '/requests', label: 'My Requests' },
  ],
  Manager: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/manager', label: 'Manager' },
  ],
  HR: [
    { to: '/', label: 'Dashboard' },
    { to: '/inbox', label: 'Inbox' },
    { to: '/requests', label: 'My Requests' },
    { to: '/delegations', label: 'Delegations' },
    { to: '/audit', label: 'Audit' },
    { to: '/hr', label: 'HR' },
  ],
  Admin: [
    { to: '/', label: 'Dashboard' },
    { to: '/workflows', label: 'Workflows' },
    { to: '/users', label: 'Users' },
    { to: '/audit', label: 'Audit' },
    { to: '/admin', label: 'Admin' },
  ],
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export const NavBar: React.FC<NavBarProps> = ({ user, onLogout }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('approveit_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    localStorage.setItem('approveit_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const roleLinks = user ? ROLE_LINKS[user.role] : [];

  return (
    <header className="navbar">
      <div className="navbar-top-row">
        <div className="navbar-left">
          <NavLink to="/" className="navbar-brand">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect width="24" height="24" rx="6" fill="#7080F3" />
              <path
                d="M7 12.5L10.5 16L17.5 8.5"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>ApproveIt</span>
          </NavLink>
          <span className="navbar-version">Workflow Engine v1.0</span>
        </div>

        <button
          type="button"
          className="hamburger-btn"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          ☰
        </button>
      </div>

      <nav
        className={`navbar-links ${menuOpen ? 'navbar-links-open' : ''}`.trim()}
        aria-label="Main navigation"
      >
        {roleLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className="navbar-link"
            onClick={() => setMenuOpen(false)}
          >
            {link.label}
          </NavLink>
        ))}
        <NavLink
          to="/health"
          className="navbar-link"
          onClick={() => setMenuOpen(false)}
        >
          Health
        </NavLink>
      </nav>

      <div className={`navbar-right ${menuOpen ? 'navbar-links-open' : ''}`.trim()}>
        <button
          type="button"
          className="theme-toggle-btn"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        {user ? (
          <>
            <NotificationBell />
            <span className="navbar-user">
              <span className="avatar">{getInitials(user.name)}</span>
              <span>{user.name}</span>
              <Badge variant="info">{user.role}</Badge>
            </span>
            <Button type="button" variant="secondary" onClick={onLogout}>
              Logout
            </Button>
          </>
        ) : (
          <div className="navbar-links">
            <NavLink to="/login" className="navbar-link" onClick={() => setMenuOpen(false)}>
              Login
            </NavLink>
            <NavLink to="/register" className="navbar-link" onClick={() => setMenuOpen(false)}>
              Register
            </NavLink>
          </div>
        )}
      </div>
    </header>
  );
};
