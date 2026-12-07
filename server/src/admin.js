// Admin API (mounted at /api/admin). Every route here requires an admin session.
import { Hono } from 'hono';
import { requireAdmin } from './util.js';

export const admin = new Hono();

admin.use('*', requireAdmin);

// Who is calling: { admin: true, user: { id, name, email } }
admin.get('/me', (c) => {
  const user = c.get('user');
  return c.json({ admin: true, user: { id: user.id, name: user.name, email: user.email } });
});
