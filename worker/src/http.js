export class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

export function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
}

export async function readJson(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        throw new HttpError(400, 'Request body must be valid JSON');
    } if (body == null || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'Request body must be a JSON object');
    }
    return body;
}

export function serialize(doc) {
        const { _id, ...rest } = doc;
        return { id: String(_id), ...rest };
    }

export function corsHeaders(env) {
    return {
        'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '8640',
    };
}

export function withCors(response, headers) {
    const res = new Response(response.body, response);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
}