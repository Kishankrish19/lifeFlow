import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { login, publicConfig } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 420 }}>
        <div className="row" style={{ marginBottom: 18 }}>
          <div className="brand-badge">LF</div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Welcome back to LifeFlow</h2>
            <div className="muted" style={{ fontSize: '0.85rem' }}>
              Sign in to your encrypted workspace
            </div>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form className="grid" onSubmit={handleSubmit}>
          <div className="field">
            <label>Email</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="row-between" style={{ marginTop: 16, fontSize: '0.86rem' }}>
          <Link to="/reset-password" className="muted">
            Forgot password?
          </Link>
          {publicConfig.allowRegistration && (
            <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 600 }}>
              Create account
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
