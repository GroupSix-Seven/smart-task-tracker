# Smart Task Tracker

Smart Task Tracker is a retro desktop-style board for personal and team tasks. We built it for our cloud computing course at UT San Antonio. Sign in to create a card, assign it, and move it through **To Do**, **In Progress**, and **Completed**.

[Open the live tracker](https://tasks.kevinwaynekelly.com/) · [Watch the project demo](https://drive.google.com/file/d/11RvH3wkq51E-HwdZmfxDMNhjDrI--FNl/view)

## Using the board

- Each card has a title, assignee, and status. Add a description or due date as needed. Filter by status or use the column counts to see how much work is left.
- Personal cards are private to their owner. Team members can view shared cards, the owner or assignee can edit them, and only the owner can delete them.
- Open **History** on a card to see who changed it, what changed, and when. To see another session’s latest changes, refresh the board.
- If you used the original browser-only tracker, open the live tracker in the browser profile where you saved your cards. You can download the originals or choose individual cards to copy into your account.

## How it works

One Cloudflare Worker serves the HTML, CSS, and JavaScript in `frontend/` and handles the JSON API under `/api/` on the same domain. After sign-in, the browser sends a signed token with each protected request. The Worker checks the user's permissions and reads or writes data in MongoDB Atlas.

For example, if one teammate moves a card to Completed while another edits its due date, the form sends only the fields each person changed. Saving the due date preserves the new status. If both people edit the same field, the last saved value wins.

| Atlas collection | What it stores |
| --- | --- |
| `users` | Accounts with unique email addresses and salted password hashes |
| `teams` | Teams, their owners, and member IDs |
| `tasks` | Each card’s current fields, owner, assignee, and optional team |
| `task_history` | Timestamped create, update, and delete records linked by task ID |

## Run locally

Use Node.js 24 with npm and a development Atlas database that your machine can reach. Install the Worker dependencies from the repository root.

```sh
cd worker
npm ci
```

Create `.dev.vars` inside `worker/` with the following entries. Replace both placeholders with local values. `DB_NAME` defaults to `tracker`.

```dotenv
MONGODB_URI=<your development Atlas connection string>
JWT_SECRET=<a randomly generated signing secret>
```

From `worker/`, initialize the development database collections and indexes, then start the board.

```sh
npm run setup-db
npm run dev
```

Open the local URL printed by Wrangler and create an account. Cloudflare deploys changes from `main` using the repository-root Wrangler configuration. Both the frontend and API ship in that deployment. [Deployment guide](docs/deployment.md)

## API

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/health` | GET, HEAD | Check that the Worker is running |
| `/api/register`, `/api/login` | POST | Create an account or sign in |
| `/api/me` | GET | Get the signed-in user |
| `/api/tasks` | GET, POST | List visible cards or create a card |
| `/api/tasks/:id` | GET, PATCH, DELETE | Read, update, or delete a card |
| `/api/tasks/:id/history` | GET | Get a card’s changes, newest first |
| `/api/teams` | GET, POST | List your teams or create a team |
| `/api/teams/:id/members` | POST | Add a registered user to a team by email |

The health, registration, and login routes are public. All other routes require an `Authorization: Bearer <token>` header.

## What we tested

We signed in to the live site with the same account in two independent Chromium sessions. We created a card in the first, changed its title, description, and status in the second, and refreshed the first to confirm the edits persisted. After deletion, the card disappeared from both boards. We checked Atlas directly and found four history records for that card. They recorded one creation, two updates, and one deletion.

We also tested validation and permissions in Postman. Invalid card fields returned `400`, a missing token returned `401`, requesting another user’s private card returned `404`, and trying to delete a visible card owned by someone else returned `403`.

## Contributors

- **Clarissa Garcia** built the original board and retro interface, set up the repository, outlined the report, and recorded the demo.
- **Alejandra Rodriguez** built the API routes, authentication, validation, permission checks, and database setup script, and tested the routes in Postman.
- **Kevin Kelly** configured Cloudflare, the custom domain, and Atlas. Kevin connected the board to the API, added support for copying older cards and saving only changed fields, and tested the integration on the live site.
