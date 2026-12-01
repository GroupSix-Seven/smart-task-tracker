export const STATUSES = ['todo', 'in_progress', 'done'];

export const isObjectId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);

export function parseDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(v)) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
}

export function validateRegister(body) {
    const errors = [];
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) errors.push('email must be a valid email address');
    if (!name || name.length > 50) errors.push('name is not required and must be 1-50 characters');
    if (password.length < 8 || password.length > 128) errors.push('password must be 8-128 characters');

    return { errors, value: { email, name, password } };
}


export function validateTaskFields(body, { partial }) {
    const errors = [];
    const value = {};

    if (!partial || 'title' in body) {
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        if (!title || title.length > 100) errors.push('title is required and must be 1-100 characters');
        else value.title = title;
    }

    if ('description' in body) {
        if (typeof body.description !== 'string' || body.description.length > 1000) {
            errors.push('description must be string of at most 1000 characters');
        } else value.description = body.description.trim();
    } else if (!partial) value.description = '';

    if ('status' in body) {
        if (!STATUSES.includes(body.status)) errors.push(`status must be one of: ${STATUSES.join(', ')}`);
        else value.status = body.status;
    } else if (!partial) value.status = 'todo';

    if ('dueDate' in body) {
        if (body.dueDate === null || body.dueDate === '') value.dueDate = null;
        else {
            const d = parseDate(body.dueDate);
            if (!d) errors.push('dueDate must be an ISO date. EX: 2026-11-29 or 2026-11-29T17:00:00Z');
            else value.dueDate = d;
        }
    } else if (!partial) value.dueDate = null;

    if (body.assigneeId != null && body.assigneeId !== '') {
        if (!isObjectId(body.assigneeId)) errors.push('assigneeId must be valid id');
        else value.assigneeId = body.assigneeId;
    }

    return { errors, value };
}