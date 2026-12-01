import { withDb } from './db.js';
import { HttpError, json, corsHeaders, withCors } from './http.js';
import { authenticate } from './auth.js';
import { register, login, me } from './routes/auth.js';
import { createTeam, listTeams, addMember } from './routes/teams.js';
import { listTasks, createTask, getTask, updateTask, deleteTask, getHistory } from './routes/tasks.js';

async function handleApi(request, env, ctx) {
	const url = new URL(request.url);
	const path = url.pathname.replace(/\/+$/, '') || '/';
	const method = request.method;

	const taskMatch = path.match(/^\/api\/tasks\/([^/]+)(\/history)?$/);
	const teamMatch = path.match(/^\/api\/teams\/([^/]+)\/members$/);
	const isPublic = path === '/api/register' || path === '/api/login';
	const isProtected = ['/api/me', '/api/tasks', '/api/teams'].includes(path) || taskMatch || teamMatch;


	// rejects unkown routes
	if (!isPublic && !isProtected) throw new HttpError(404, 'API route not found');
	
	if (!env.MONGODB_URI || !env.JWT_SECRET) throw new HttpError(500, 'Server is not configured');

	return withDb(env, ctx, async (db) => {
		const c = { request, env, db, url, user: null, params: {} };

		if (method === 'POST' && path === '/api/register') return register(c);
		if (method === 'POST' && path === '/api/login') return login(c);
		if (isPublic) throw new HttpError(405, 'Method not allowed');

		c.user = await authenticate(request, env, db);

		if (path == '/api/me' && method === 'GET') return me(c);

		if (path === '/api/tasks') {
			if (method === 'GET') return listTasks(c);
			if (method === 'POST') return createTask(c);
		}

		if (path === '/api/teams') {
			if (method === 'GET') return listTeams(c);
			if (method === 'POST') return createTeam(c);
		}

		if (teamMatch && method === 'POST') {
			c.params.id = teamMatch[1];
			return addMember(c);
		}

		if (taskMatch) {
			c.params.id = taskMatch[1];
			if (taskMatch[2]) {
				if (method === 'GET') return getHistory(c);
			} else {
				if (method === 'GET') return getTask(c);
				if (method === 'PATCH') return updateTask(c);
				if (method === 'DELETE') return deleteTask(c);
			}
		}

		throw new HttpError(405, 'Method not allowed');
	});
}


export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return Response.json({ error: "Method not allowed" }, {
          status: 405,
          headers: { Allow: "GET, HEAD" }
        });
      }

      const response = Response.json({ status: "ok", service: "smart-task-tracker" });
      return request.method === "HEAD"
        ? new Response(null, { headers: response.headers })
        : response;
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      const cors = corsHeaders(env);
	  if (request.method === 'OPTIONS') return new Response (null, { status: 204, headers: cors });
	  
	  try {
		return withCors(await handleApi(request, env, ctx), cors);
	  } catch (err) {
		if (err instanceof HttpError) {
			return withCors(json({ error: err.message, details: err.details }, err.status), cors);
		}
		console.error(err);
		return withCors(json({ error: 'Internal server error' }, 500), cors);
	  }
	}

    return env.ASSETS.fetch(request);
  }
};