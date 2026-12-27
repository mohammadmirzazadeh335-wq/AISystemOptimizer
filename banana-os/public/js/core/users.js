// Local user accounts. Passwords are never stored in clear text: they are
// salted and hashed with PBKDF2-SHA256 through the Web Crypto API, which only
// exists in secure contexts (https or localhost).
import { read, write } from './store.js';

const ITERATIONS = 150000;
const COLORS = ['banana', 'purple'];

const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function hasCrypto() {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}

async function derive(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(saltHex), iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(bits);
}

export function listUsers() {
  return read('users', []);
}

export function getUser(id) {
  return listUsers().find((u) => u.id === id) || null;
}

export async function createUser(name, password = '') {
  const clean = name.trim();
  if (!clean) throw new Error('Name is required');
  if (clean.length > 32) throw new Error('Name is too long');
  const users = listUsers();
  if (users.some((u) => u.name.toLowerCase() === clean.toLowerCase())) throw new Error('A user with this name already exists');
  const user = {
    id: `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    color: COLORS[users.length % COLORS.length],
    salt: null,
    hash: null,
    createdAt: new Date().toISOString(),
  };
  if (password) {
    user.salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    user.hash = await derive(password, user.salt);
  }
  write('users', [...users, user]);
  return user;
}

export async function setPassword(id, password) {
  const users = listUsers();
  const user = users.find((u) => u.id === id);
  if (!user) throw new Error('Unknown user');
  if (!password) {
    user.salt = null;
    user.hash = null;
  } else {
    if (password.length < 4) throw new Error('Password must be at least 4 characters');
    user.salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    user.hash = await derive(password, user.salt);
  }
  write('users', users);
  return user;
}

export async function verifyPassword(user, password) {
  if (!user.hash) return true; // account without a password
  return (await derive(password, user.salt)) === user.hash;
}

export function removeUser(id) {
  const users = listUsers().filter((u) => u.id !== id);
  write('users', users);
  return users;
}

/** Initial color/initial badge used for avatars. */
export function avatarInitial(user) {
  return (user?.name || '?').trim().charAt(0).toUpperCase();
}
