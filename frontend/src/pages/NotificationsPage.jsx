import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client.js';

export function NotificationsPage() {
  const { refreshNotificationsBadge } = useOutletContext() || {};
  const [data, setData] = useState({ items: [], unreadCount: 0 });
  const [error, setError] = useState('');

  async function loadNotifications() {
    try {
      const res = await apiRequest('/notifications');
      setData(res);
      refreshNotificationsBadge?.();
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  async function markRead(id) {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    loadNotifications();
  }

  async function markAllRead() {
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
    loadNotifications();
  }

  async function remove(id) {
    await apiRequest(`/notifications/${id}`, { method: 'DELETE' });
    loadNotifications();
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row-between" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Notifications & Reminders</h1>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Task deadlines, upcoming events, habit reminders, and goal alerts
          </div>
        </div>
        {data.unreadCount > 0 && (
          <button className="btn btn-primary btn-sm" onClick={markAllRead}>
            <CheckCheck size={15} /> Mark All Read
          </button>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {data.items.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          No active reminders right now. You are right on track!
        </div>
      ) : (
        <div className="grid" style={{ gap: 10 }}>
          {data.items.map((n) => (
            <div
              key={n.notificationId}
              className="card row-between"
              style={{ borderLeft: `4px solid ${n.readStatus ? 'var(--border)' : 'var(--accent)'}` }}
            >
              <div>
                <div className="row" style={{ marginBottom: 4 }}>
                  <span className="badge">{n.entityType}</span>
                  {!n.readStatus && <span className="badge badge-high">Unread</span>}
                </div>
                <div style={{ fontWeight: 600 }}>{n.title}</div>
                <div className="muted" style={{ fontSize: '0.88rem' }}>{n.message}</div>
              </div>
              <div className="row">
                {!n.readStatus && (
                  <button className="btn btn-sm" onClick={() => markRead(n.notificationId)}>
                    Mark Read
                  </button>
                )}
                <button className="btn btn-sm btn-danger" onClick={() => remove(n.notificationId)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
