import { ObjectId } from 'mongodb';
import { HttpError, json, readJson } from '../http.js';
import { isObjectId } from '../validate.js';

async function withMembers(db, teams) {
    const ids = [...new Set(teams.flatMap((t) => t.memberIds.map(String)))].map((id) => new ObjectId(id));
    const users = await db.collection('users').find({ _id: { $in: ids } }).project({ name: 1, email: 1 }).toArray();
    const byId = new Map(users.map((u) => [String(u._id), { id: String(u._id), name: u.name, email: u.email }]));
    return teams.map((t) => ({
        id: String(t._id),
        name: t.name,
        ownerId: String(t.ownerId),
        createdAt: t.createdAt,
        members: t.memberIds.map((m) => byId.get(String(m))).filter(Boolean),
    }));
}

export async function createTeam({ request, db, user }) {
    const body = await readJson(request);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 60) {
        throw new HttpError(400, 'Validation failed', ['name is required and must be 1-60 characters']);
    }

    const team = { name, ownerId: user._id, memberIds: [user._id], createdAt: new Date() };
    const result = await db.collection('teams').insertOne(team);
    team._id = result.insertedId;
    await db.collection('users').updateOne({ _id: user._id }, { $addToSet: { teamIds: team._id } });

    const [out] = await withMembers(db, [team]);
    return json(out, 201);
}

export async function listTeams({ db, user }) {
    const teams = await db.collection('teams').find({ memberIds: user._id }).toArray();
    return json(await withMembers(db, teams));
}

export async function addMember({ request, db, user, params }) {
    if (!isObjectId(params.id)) throw new HttpError(400, 'Invalid team id');
    const team = await db.collection('teams').findOne({ _id: new ObjectId(params.id) });
    if (!team || !team.memberIds.some((m) => String(m) === String(user._id))) {
        throw new HttpError(404, 'Team not found');
    }

    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email) throw new HttpError(400, 'Validation failed', ['email is required']);

    const newMember = await db.collection('users').findOne({ email });
    if (!newMember) throw new HttpError(404, 'No registered user with that email');

    await db.collection('teams').updateOne({ _id: team._id }, { $addToSet: { memberIds: newMember._id } });
    await db.collection('users').updateOne({ _id: newMember._id }, { $addToSet: { teamIds: team._id } });

    const updated = await db.collection('teams').findOne({ _id: team._id });
    const [out] = await withMembers(db, [updated]);
    return json(out);
}