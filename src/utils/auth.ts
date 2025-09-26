import { Context } from 'hono';
import { jwt, sign, verify } from 'hono/jwt';
import { getCookie, setCookie } from 'hono/cookie';
import bcrypt from 'bcryptjs';
import { Bindings, AuthPayload, User } from '../types';

// JWT secret - in production this should be in environment variables
const JWT_SECRET = 'your-super-secret-jwt-key-change-in-production';

export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}

export async function generateToken(user: User): Promise<string> {
  const payload: AuthPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 // 7 days
  };
  
  return await sign(payload, JWT_SECRET);
}

export async function verifyToken(token: string): Promise<AuthPayload | null> {
  try {
    const payload = await verify(token, JWT_SECRET) as AuthPayload;
    return payload;
  } catch (error) {
    return null;
  }
}

export function setAuthCookie(c: Context, token: string) {
  setCookie(c, 'auth_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/'
  });
}

export function clearAuthCookie(c: Context) {
  setCookie(c, 'auth_token', '', {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    maxAge: 0,
    path: '/'
  });
}

export async function getAuthenticatedUser(c: Context<{ Bindings: Bindings }>): Promise<User | null> {
  const token = getCookie(c, 'auth_token');
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  // Check if token is expired
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  // Fetch user from database
  try {
    const user = await c.env.DB.prepare(`
      SELECT id, email, phone, role, email_verified, phone_verified, created_at, updated_at
      FROM users 
      WHERE id = ? AND email = ?
    `).bind(payload.userId, payload.email).first<User>();

    return user || null;
  } catch (error) {
    console.error('Error fetching user:', error);
    return null;
  }
}

// Middleware for protecting routes
export async function requireAuth(c: Context<{ Bindings: Bindings }>, next: () => Promise<void>) {
  const user = await getAuthenticatedUser(c);
  if (!user) {
    return c.json({ success: false, error: 'Authentication required' }, 401);
  }
  
  c.set('user', user);
  await next();
}

// Middleware for role-based access
export function requireRole(roles: string[]) {
  return async (c: Context<{ Bindings: Bindings }>, next: () => Promise<void>) => {
    const user = c.get('user') as User;
    if (!user || !roles.includes(user.role)) {
      return c.json({ success: false, error: 'Insufficient permissions' }, 403);
    }
    await next();
  };
}