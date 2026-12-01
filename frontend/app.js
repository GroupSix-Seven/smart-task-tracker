const byId = id => document.getElementById(id);
const labels = { todo: "To Do", in_progress: "In Progress", done: "Completed" };
const columns = { todo: byId("todo"), in_progress: byId("progress"), done: byId("completed") };
const form = byId("task-form");
const authForm = byId("auth-form");
const deleteDialog = byId("delete-dialog");
const tokenKey = "smart-task-tracker.session";
let token = sessionStorage.getItem(tokenKey);
let user = null;
let tasks = [];
let teams = [];
let editingId = null;
let originalValues = null;
let pendingDeleteId = null;
let registering = false;
let busy = false;
let boardReady = false;

function notify(message, error = false) {
    const notice = byId("notice");
    notice.textContent = message;
    notice.classList.toggle("error", error);
}

async function api(path, method = "GET", body) {
    const headers = { Accept: "application/json" };
    const requestToken = token;
    if (requestToken) headers.Authorization = `Bearer ${requestToken}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(`/api/${path}`, {
        method, headers, cache: "no-store", body: JSON.stringify(body)
    });
    if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`The task service returned an unexpected response (HTTP ${response.status}).`);
    }
    const result = await response.json();
    if (!response.ok) {
        if (response.status === 401 && requestToken && requestToken === token) signOut();
        const message = Array.isArray(result.details) && result.details.length
            ? result.details.join(". ") : result.error;
        throw new Error(message || `Request failed (HTTP ${response.status}).`);
    }
    return result;
}

// Keep the form and board stable while a request is in flight, including double clicks.
async function run(action) {
    if (busy) return;
    busy = true;
    const controls = [byId("workspace-controls"), byId("account-controls"), byId("dialog-controls"), byId("legacy-copy")];
    controls.forEach(group => { group.disabled = true; });
    try {
        notify("");
        await action();
    } catch (error) {
        notify(error.message, true);
    } finally {
        controls.forEach(group => { group.disabled = false; });
        busy = false;
    }
}

function showAccount() {
    byId("auth-panel").hidden = Boolean(user);
    byId("board-panel").hidden = !user;
    byId("signed-in-as").textContent = user ? `Signed in as ${user.name} (${user.email})` : "";
}

function signOut() {
    sessionStorage.removeItem(tokenKey);
    token = null;
    user = null;
    tasks = [];
    teams = [];
    boardReady = false;
    byId("legacy-copy-controls").hidden = true;
    byId("team").replaceChildren(new Option("Personal", ""));
    byId("filter").value = "All";
    if (deleteDialog.open) deleteDialog.close();
    resetForm();
    renderTasks();
    showAccount();
}

function setAuthMode(createAccount) {
    registering = createAccount;
    const name = byId("auth-name");
    name.hidden = !registering;
    name.required = registering;
    byId("auth-password").autocomplete = registering ? "new-password" : "current-password";
    byId("auth-password").minLength = registering ? 8 : 1;
    byId("auth-submit").textContent = registering ? "Create account" : "Sign in";
    byId("auth-switch").textContent = registering ? "Use existing account" : "Create an account";
}

byId("auth-switch").onclick = () => { setAuthMode(!registering); notify(""); };
authForm.onsubmit = event => {
    event.preventDefault();
    run(async () => {
        const credentials = { email: byId("auth-email").value.trim(), password: byId("auth-password").value };
        if (registering) credentials.name = byId("auth-name").value.trim();
        const session = await api(registering ? "register" : "login", "POST", credentials);
        token = session.token;
        sessionStorage.setItem(tokenKey, token);
        user = session.user;
        authForm.reset();
        setAuthMode(false);
        showAccount();
        await loadBoard();
    });
};
byId("sign-out").onclick = () => { signOut(); notify(""); };

function setAssignees(selected = user?.id) {
    const team = teams.find(item => item.id === byId("team").value);
    const members = team?.members || (user ? [user] : []);
    const list = byId("assigned");
    list.replaceChildren(...members.map(member => new Option(
        member.id === user.id ? `${member.name} (me)` : `${member.name} (${member.email})`, member.id
    )));
    if (members.some(member => member.id === selected)) list.value = selected;
}

function resetForm() {
    editingId = null;
    originalValues = null;
    form.reset();
    byId("team").disabled = false;
    setAssignees();
    byId("submit-button").textContent = "+ Add Card";
    byId("cancel-edit").hidden = true;
}

async function loadBoard() {
    boardReady = false;
    byId("legacy-copy-controls").hidden = true;
    byId("task-editor").disabled = true;
    const [loadedTasks, loadedTeams] = await Promise.all([api("tasks"), api("teams")]);
    tasks = loadedTasks;
    teams = loadedTeams;
    byId("team").replaceChildren(new Option("Personal", ""), ...teams.map(team => new Option(team.name, team.id)));
    resetForm();
    renderTasks();
    byId("task-editor").disabled = false;
    boardReady = true;
    byId("legacy-copy-controls").hidden = !byId("legacy-card").options.length;
}
byId("refresh").onclick = () => run(loadBoard);
byId("team").onchange = () => setAssignees();

function editTask(task) {
    editingId = task.id;
    byId("title").value = task.title;
    byId("description").value = task.description;
    byId("due-date").value = task.dueDate?.slice(0, 10) || "";
    byId("status").value = task.status;
    byId("team").value = task.teamId || "";
    byId("team").disabled = true;
    setAssignees(task.assigneeId);
    originalValues = readCardForm();
    byId("submit-button").textContent = "Save Changes";
    byId("cancel-edit").hidden = false;
    byId("title").focus();
}

function storeCard(saved) {
    const index = tasks.findIndex(task => task.id === saved.id);
    if (index < 0) tasks.unshift(saved);
    else tasks[index] = saved;
    renderTasks();
}

function readCardForm() {
    return {
        title: byId("title").value.trim(), description: byId("description").value.trim(),
        status: byId("status").value, assigneeId: byId("assigned").value,
        dueDate: byId("due-date").value || null
    };
}

form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
        const values = readCardForm();
        let saved;
        if (editingId) {
            const changes = Object.fromEntries(Object.entries(values)
                .filter(([field, value]) => value !== originalValues[field]));
            if (!Object.keys(changes).length) {
                resetForm();
                return;
            }
            saved = await api(`tasks/${editingId}`, "PATCH", changes);
        } else {
            values.teamId = byId("team").value || null;
            saved = await api("tasks", "POST", values);
        }
        storeCard(saved);
        resetForm();
        notify("Card saved.");
    });
};
byId("cancel-edit").onclick = resetForm;

function textElement(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
}

function actionButton(label, handler) {
    const element = textElement("button", label);
    element.type = "button";
    element.onclick = handler;
    return element;
}

function memberName(id, team) {
    if (id === user?.id) return user.name;
    return team?.members.find(member => member.id === id)?.name || id;
}

function changeValue(field, value, team) {
    if (value == null || value === "") return "(none)";
    if (field === "status") return labels[value] || value;
    if (field === "assigneeId") return memberName(value, team);
    if (field === "teamId") return team?.name || value;
    if (field === "dueDate") return value.slice(0, 10);
    return value;
}

async function showHistory(task, panel, team) {
    if (!panel.hidden) { panel.hidden = true; return; }
    const entries = await api(`tasks/${task.id}/history`);
    panel.replaceChildren(textElement("strong", "Change History"));
    for (const entry of entries) {
        const action = { create: "Created", update: "Updated", delete: "Deleted" }[entry.action] || entry.action;
        panel.append(textElement("p", `${new Date(entry.timestamp).toLocaleString()} · ${action} by ${entry.userName}`));
        if (entry.action === "update") {
            for (const [field, change] of Object.entries(entry.changes || {})) {
                const name = { assigneeId: "Assigned", dueDate: "Due date" }[field] || field;
                panel.append(textElement("p", `${name}: ${changeValue(field, change.from, team)} → ${changeValue(field, change.to, team)}`));
            }
        }
    }
    if (!entries.length) panel.append(textElement("p", "No recorded changes."));
    panel.hidden = false;
}

function makeCard(task) {
    const card = document.createElement("article");
    card.className = "task-card";
    const team = teams.find(item => item.id === task.teamId);
    const owner = task.ownerId === user.id;
    const editable = owner || (Boolean(task.teamId) && task.assigneeId === user.id);
    card.append(textElement("h3", task.title));
    if (task.description) card.append(textElement("p", task.description));
    if (team) card.append(textElement("p", `Team: ${team.name}`));
    card.append(textElement("p", `Assigned: ${memberName(task.assigneeId, team)}`));
    if (task.dueDate) card.append(textElement("p", `Due: ${task.dueDate.slice(0, 10)}`));

    const status = document.createElement("select");
    status.setAttribute("aria-label", `Status for ${task.title}`);
    status.replaceChildren(...Object.entries(labels).map(([value, label]) => new Option(label, value)));
    status.value = task.status;
    status.disabled = !editable;
    status.onchange = () => {
        const value = status.value;
        status.value = task.status;
        run(async () => {
            storeCard(await api(`tasks/${task.id}`, "PATCH", { status: value }));
            if (editingId === task.id) {
                originalValues.status = value;
                byId("status").value = value;
            }
        });
    };
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const history = document.createElement("div");
    history.className = "task-history";
    history.hidden = true;
    if (editable) actions.append(actionButton("Edit", () => editTask(task)));
    actions.append(actionButton("History", () => run(() => showHistory(task, history, team))));
    if (owner) actions.append(actionButton("Delete", () => {
        pendingDeleteId = task.id;
        byId("delete-message").textContent = `Are you sure you want to permanently delete "${task.title}"?`;
        deleteDialog.showModal();
    }));
    card.append(status, actions, history);
    return card;
}

function renderTasks() {
    const filter = byId("filter").value;
    for (const [status, column] of Object.entries(columns)) {
        column.replaceChildren();
        column.parentElement.hidden = filter !== "All" && filter !== status;
    }
    for (const task of tasks) {
        if (columns[task.status] && (filter === "All" || filter === task.status)) {
            columns[task.status].append(makeCard(task));
        }
    }
    const counts = Object.entries(labels).map(([status, label]) =>
        `${label}: ${tasks.filter(task => task.status === status).length}`
    );
    byId("task-counts").textContent = [`Total: ${tasks.length}`, ...counts].join(" | ");
}
byId("filter").onchange = renderTasks;

byId("confirm-delete").onclick = () => run(async () => {
    const id = pendingDeleteId;
    if (!id) return;
    // Close first so service errors remain visible in the main status area.
    deleteDialog.close();
    await api(`tasks/${id}`, "DELETE");
    tasks = tasks.filter(task => task.id !== id);
    if (editingId === id) resetForm();
    renderTasks();
    notify("Card deleted.");
});
byId("cancel-delete").onclick = byId("close-dialog").onclick = () => deleteDialog.close();
deleteDialog.onclose = () => { pendingDeleteId = null; };

// Older boards had no account ownership. Let the user choose each card to copy;
// keep the original local records and history available for download.
function prepareLegacyCards() {
    const raw = localStorage.getItem("tasks");
    if (!raw) return;
    let cards;
    try { cards = JSON.parse(raw); } catch { /* The raw backup is still available. */ }
    if (Array.isArray(cards) && !cards.length) return;
    byId("legacy").hidden = false;
    const backup = byId("legacy-backup");
    backup.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    const list = byId("legacy-card");
    if (!Array.isArray(cards)) return;
    cards.forEach((card, index) => {
        if (card && typeof card.title === "string") list.add(new Option(card.title, String(index)));
    });
    if (!list.options.length) return;
    byId("legacy-copy").onclick = () => {
        if (!user || !boardReady || busy) return;
        const card = cards[Number(list.value)];
        resetForm();
        byId("title").value = card.title;
        byId("description").value = card.description || "";
        byId("due-date").value = (card.dueDate || "").slice(0, 10);
        byId("status").value = Object.keys(labels).find(key => labels[key] === card.status) || "todo";
        notify(`Review the card before saving it to your account. Previous assignee: ${card.assigned || "unspecified"}.`);
        byId("title").focus();
    };
}

prepareLegacyCards();
showAccount();
if (token) run(async () => {
    user = await api("me");
    showAccount();
    await loadBoard();
});
