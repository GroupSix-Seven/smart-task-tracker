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

## Current functionality

This sets up hosting and the backend entry point. The frontend still saves tasks in browser local storage. MongoDB Atlas integration and task API endpoints have not been implemented. No database credentials are required for this initial deployment.

## Local development

From the repository root, run `npx wrangler dev`.
