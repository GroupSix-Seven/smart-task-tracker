import { ObjectId } from 'mongodb';
import { HttpError } from './http.js';
import { isObjectId } from './validate.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const PBKDF2_ITERATIONS = 100000;
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function toBase64Url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}


// password 
export async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256'},
      key,
      256
  );
  return { hash: toBase64Url(new Uint8Array(bits)), salt: toBase64Url(salt) };
}

export async function verifyPassword(password, hash, saltB64) {
  const { hash: candidate } = await hashPassword(password, fromBase64Url(saltB64));
  return safeEqual(candidate, hash);
}

// jwt 
const hmacKey = (secret, usages) =>
  crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usages);

export async function signJwt(payload, secret) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = toBase64Url(encoder.encode(JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS })));
  const data = `${header}.${body}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), encoder.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}


export async function verifyJwt(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const ok = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret, ['verify']),
      fromBase64Url(sig),
      encoder.encode(`${header}.${body}`)
    );
    if (!ok) return null;
    const payload = JSON.parse(decoder.decode(fromBase64Url(body)));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}


// request authentication 
export async function authenticate(request, env, db) {
  const match = (request.headers.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!match) throw new HttpError(401, 'Missing Authorization header');

  const payload = await verifyJwt(match[1], env.JWT_SECRET);
  if (!payload || !isObjectId(payload.sub)) throw new HttpError(401, 'Invalid or expired token');

  const user = await db.collection('users').findOne({ _id: new ObjectId(payload.sub) });
  if (!user) throw new HttpError(401, 'User no longer exists');
  user.teamIds = user.teamIds || [];
  return user;
}