export function nowIso() {
  return new Date().toISOString();
}

export function getTodayInTimezone(timezone = 'UTC', dateObj = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(dateObj);
  } catch {
    return dateObj.toISOString().slice(0, 10);
  }
}

export function getDayOfWeekInTimezone(timezone = 'UTC', dateStr = null) {
  const target = dateStr ? new Date(`${dateStr}T12:00:00Z`) : new Date();
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      weekday: 'short',
    }).format(target);
  } catch {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[target.getUTCDay()];
  }
}

export function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function parseTtlToSeconds(ttl, fallbackSeconds = 900) {
  if (typeof ttl === 'number') return ttl;
  const match = String(ttl || '').trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackSeconds;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * (multipliers[unit] || 60);
}

export function computeNextRecurrenceDate(currentDueDate, recurrenceRule, timezone = 'UTC') {
  if (!recurrenceRule || recurrenceRule === 'none') return null;
  const base = currentDueDate || getTodayInTimezone(timezone);
  const rule = typeof recurrenceRule === 'string' ? { type: recurrenceRule } : recurrenceRule;
  const type = (rule.type || '').toLowerCase();
  const interval = Math.max(1, Number(rule.interval || 1));

  if (type === 'daily') {
    return addDaysToDateStr(base, interval);
  }
  if (type === 'weekly') {
    return addDaysToDateStr(base, 7 * interval);
  }
  if (type === 'monthly') {
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + interval, d));
    return dt.toISOString().slice(0, 10);
  }
  return null;
}
