# Deploy to one Cloudflare Worker

The Worker serves the existing frontend from `frontend/` and handles backend requests under `/api/`.

## Cloudflare Git build settings

- Repository: `GroupSix-Seven/smart-task-tracker`
- Production branch: `main`
- Project name: `smart-task-tracker`
- Root directory: repository root (leave blank or use `/`)
- Build command: leave blank; the frontend is plain HTML, CSS, and JavaScript
- Deploy command: `npx wrangler deploy`
- Preview builds: optional; leave disabled for initial setup

Wrangler reads `wrangler.jsonc` from the repository root. Do not set the build root to `frontend/` or `worker/`.

The custom domain is `tasks.kevinwaynekelly.com`. Wrangler configures its DNS and HTTPS during deployment. The main domain `kevinwaynekelly.com` keeps its existing website.

After deployment, open `https://tasks.kevinwaynekelly.com` for the website and `https://tasks.kevinwaynekelly.com/api/health` for the backend health check. Unknown `/api/` routes return a JSON 404.

## Connect the board to MongoDB

Set `MONGODB_URI` and `JWT_SECRET` as Worker secrets in the production environment. Use the Atlas connection string for the project's database user and a randomly generated signing secret. The Worker uses the `tracker` database by default. Set `DB_NAME` if the project uses a different database. Keep the secret values out of Git and the frontend.

The board uses the same domain for sign-in and task requests. To verify a deployment, sign in, add a card and open the board in a second browser session with the same account. Move the card in the second session and reload the first one. A successful `/api/health` response only confirms that the Worker is running.

## Local development

From the repository root, run `npx wrangler dev`.
