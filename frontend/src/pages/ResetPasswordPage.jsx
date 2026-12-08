import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleRequestReset(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const data = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        auth: false,
        body: { email },
      });
      if (data.devResetToken) {
        setToken(data.devResetToken);
        setMessage(`SMTP not configured yet — dev token populated below: ${data.devResetToken}`);
      } else {
        setMessage(data.message);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        auth: false,
        body: { token, newPassword },
      });
      setMessage('Password reset successfully! You can now sign in.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 440 }}>
        <h2 style={{ marginTop: 0 }}>Password Reset</h2>
        {error && <div className="alert alert-error" style={{ marginBottom: 12 }}>{error}</div>}
        {message && <div className="alert alert-success" style={{ marginBottom: 12 }}>{message}</div>}

        <form className="grid" onSubmit={handleRequestReset} style={{ marginBottom: 20 }}>
          <div className="field">
            <label>1. Request Reset Link (via configured SMTP)</label>
            <input
              type="email"
              className="input"
              placeholder="Enter your account email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn">Send Reset Email</button>
        </form>

        <form className="grid" onSubmit={handleConfirmReset}>
          <div className="field">
            <label>2. Reset Token</label>
            <input
              className="input"
              placeholder="Paste token from email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>New Password (min 8 chars)</label>
            <input
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary">Reset Password</button>
        </form>

        <div style={{ marginTop: 16, textAlign: 'center', fontSize: '0.88rem' }}>
          <Link to="/login" style={{ color: 'var(--accent)' }}>Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
