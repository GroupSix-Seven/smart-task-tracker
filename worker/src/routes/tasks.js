import { ObjectId } from 'mongodb';
import { HttpError, json, readJson, serialize } from '../http.js';
import { isObjectId, validateTaskFields, STATUSES } from '../validate.js';

const EDITABLE = ['title', 'description', 'status', 'dueDate', 'assigneeId'];

const sameId = (a, b) => a != null && b != null && String(a) === String(b);
const isTeamMember = (user, teamId) => user.teamIds.some((t) => sameId(t, teamId));
const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// permissions
// all team members can read tasks
// edit only for owner or the person assigned the task (aka assignee) 
// delete only for owner of tasks
function canRead(user, task) {
    return task.teamId ? isTeamMember(user, task.teamId) : sameId(task.ownerId, user._id);
}

function canEdit(user, task) {
    if (!canRead(user, task)) return false;
    return sameId(task.ownerId, user._id) || (task.teamId && sameId(task.assigneeId, user._id));
}

function canDelete(user, task) {
    return canRead(user, task) && sameId(task.ownerId, user._id);
}

const logHistory = (db, taskId, userId, action, changes) => db.collection('task_history').insertOne({ taskId, userId, action, changes, timestamp: new Date() });

// helpers
async function loadTask({ db, user, params }) {
    if (!isObjectId(params.id)) throw new HttpError(400, 'Invalid task id');
    const task = await db.collection('tasks').findOne({ _id: new ObjectId(params.id) });

    if (!task || !canRead(user,task)) throw new HttpError(404, 'Task not found');
    return task;
}

async function checkAssignee(db, teamId, ownerId, assigneeId) {
    if (!teamId) {
        if (!sameId(assigneeId, ownerId)) {
            throw new HttpError(400, 'Validation failed', ['Personal tasks can only be assigned to yourself']);
        }
        return;
    }
    const team = await db.collection('teams').findOne({ _id: teamId });
    if (!team || !team.memberIds.some((m) => sameId(m, assigneeId))) {
        throw new HttpError(400, 'Validation failed', ['assigneeId must be a member of the team']);
    }
}

// handlers
export async function listTasks({ db, user, url }) {
    const q = url.searchParams;
    const and = [
        {
            $or: [
                { teamId: null, ownerId: user._id },
                ...(user.teamIds.length ? [{ teamId: { $in: user.teamIds } }] : []),
            ],
        },
    ];

    const status = q.get('status');
    if(status) {
        if (!STATUSES.includes(status)) throw new HttpError(400, `status must be one of: ${STATUSES.join(', ')}`);
        and.push({ status });
    }

    const teamId = q.get('teamId');
    if (teamId === 'personal') and.push({ teamId: null });
    else if (teamId) {
        if (!isObjectId(teamId)) throw new HttpError(400, 'Invalid teamId');
        and.push({ teamId: new ObjectId(teamId) });
    }

    if (q.get('mine') === 'true') and .push({ assigneeId: user._id });
    if (q.get('overdue') === 'true') and .push({ dueDate: { $lt: new Date() }, status: { $ne: 'done' } });

    const tasks = await db.collection('tasks').find({ $and: and }).sort({ createdAt: -1 }).limit(200).toArray();
    return json(tasks.map(serialize));
}

export async function createTask({ request, db, user }) {
    const body = await readJson(request);
    const { errors, value } = validateTaskFields(body, { partial: false });

    let teamId = null;
    if (body.teamId != null && body.teamId !== '') {
        if (!isObjectId(body.teamId)) errors.push('teamId must be a valid id');
        else teamId = new ObjectId(body.teamId);
    }

    if (errors.length) throw new HttpError(400, 'Validation failed', errors);

    if (teamId && !isTeamMember(user, teamId)) throw new HttpError(403, 'You are not a member of that team');

    const assigneeId = value.assigneeId ? new ObjectId(value.assigneeId) : user._id;
    await checkAssignee(db, teamId, user._id, assigneeId);

    const now = new Date();
    const task = {
        title: value.title,
        description: value.description,
        status: value.status,
        dueDate: value.dueDate,
        ownerId: user._id,
        assigneeId,
        teamId,
        createdAt: now,
        updatedAt: now,
    };

    const result = await db.collection('tasks').insertOne(task);
    task._id = result.insertedId;

    await logHistory(db, task._id, user._id, 'create', {
        title: { from: null, to: task.title },
        status: { from: null, to: task.status },
        dueDate: { from: null, to: task.dueDate },
        assigneeId: { from: null, to: task.assigneeId },
        teamId: { from: null, to: task.teamId },
    });

    return json(serialize(task), 201);
}

export async function getTask(c) {
    return json(serialize(await loadTask(c)));
}

export async function updateTask(c) {
    const { request, db, user } = c;
    const task = await loadTask(c);
    if (!canEdit(user, task)) throw new HttpError(403, 'You do not have permission to edit this task');

    const body = await readJson(request);
    const { errors, value } = validateTaskFields(body, { partial: true });
    if (errors.length) throw new HttpError(400, 'Validation failed', errors);

    const updates = {};
    for (const field of EDITABLE) {
        if (field in value) updates[field] = field === 'assigneeId' ? new ObjectId(value[field]) : value[field];
    }
    if (!Object.keys(updates).length) throw new HttpError(400, `Provide at least one of: ${EDITABLE.join(', ')}`);

    if (updates.assigneeId) await checkAssignee(db, task.teamId, task.ownerId, updates.assigneeId);

    const changes = {};
    for (const [field, to] of Object.entries(updates)) {
        if (!sameValue(task[field], to)) changes[field] = { from: task[field] ?? null, to };   
    }
    if (!Object.keys(changes).length) return json(serialize(task)); // nothing changes

    const set = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.to]));
    set.updatedAt = new Date();
    await db.collection('tasks').updateOne({ _id: task._id }, { $set: set });
    await logHistory(db, task._id, user._id, 'update', changes);

    return json(serialize({ ...task, ...set }));
}

export async function deleteTask(c) {
    const { db, user } = c;
    const task = await loadTask(c);
    if (!canDelete(user, task)) throw new HttpError(403, 'Only the task owner can delete this task');
    
    await db.collection('tasks').deleteOne({ _id: task._id });

    await logHistory(db, task._id, user._id, 'delete', { title: { from: task.title, to: null } });

    return json({ deleted: true, id: String(task._id) });
}

export async function getHistory(c) {
    const { db } = c;
    const task = await loadTask(c);
    const entries = await db
    .collection('task_history')
    .find({ taskId: task._id })
    .sort({ timestamp: -1 })
    .limit(200)
    .toArray();

    const userIds = [...new Set(entries.map((e) => String(e.userId)))].map((id) => new ObjectId(id));
    const users = await db.collection('users').find({ _id: { $in: userIds } }).project({ name: 1 }).toArray();
    const names = new Map(users.map((u) => [String(u._id), u.name]));

    return json(entries.map((e) => ({ ...serialize(e), userName: names.get(String(e.userId)) || 'Unknown' })));
}