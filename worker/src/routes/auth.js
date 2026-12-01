import { HttpError, json, readJson } from '../http.js';
import { hashPassword, verifyPassword, signJwt } from '../auth.js';
import { validateRegister } from '../validate.js';

export function publicUser(u) {
    return {
        id: String(u._id),
        email: u.email,
        name: u.name,
        teamIds: (u.teamIds || []).map(String),
        createdAt: u.createdAt,
    };
}

export async function register({ request, env, db }) {
    const body = await readJson(request);
    const { errors, value } = validateRegister(body);
    if (errors.length) throw new HttpError(400, 'Validation failed', errors);

    const users = db.collection('users');
    if (await users.findOne({ email: value.email })) throw new HttpError(409, 'Email is already registered');

    const { hash, salt } = await hashPassword(value.password);
    const doc = {
        email: value.email,
        name: value.name,
        passwordHash: hash,
        salt, 
        teamIds: [],
        createdAt: new Date(),
    };

    try {
        const result = await users.insertOne(doc);
        doc._id = result.insertedId;
    } catch (err) {
        if (err.code === 11000) throw new HttpError(409, 'Email is already registerd');
        throw err;
    }

    const token = await signJwt({ sub: String(doc._id) }, env.JWT_SECRET);
    return json({ token, user: publicUser(doc) }, 201);
}

export async function login({ request, env, db }) {
    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const user = email && password ? await db.collection('users').findOne({ email }) : null;

    if (!user || !(await verifyPassword(password, user.passwordHash, user.salt))) {
        throw new HttpError(401, 'Invalid email or password');
    }

    const token = await signJwt({ sub: String(user._id) }, env.JWT_SECRET);
    return json({ token, user: publicUser(user) });
}

export async function me({ user }) {
    return json(publicUser(user));
}