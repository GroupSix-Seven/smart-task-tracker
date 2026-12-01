import { MongoClient } from 'mongodb';
import dns from 'node:dns';

dns.setServers(['1.1.1.1', '8.8.8.8']);

if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set. Put it in .dev.vars and run: npm run setup-db');
    process.exit(1);
}

const client = new MongoClient(process.env.MONGODB_URI);

try {
    await client.connect();
    const db = client.db(process.env.DB_NAME || 'tracker');
    
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const name of ['users', 'teams', 'tasks', 'task_history']) {
        if (!existing.has(name)) await db.createCollection(name);
    }

    // indexes
    await db.collection("users").createIndex({ email: 1 }, { unique: true });
    await db.collection("teams").createIndex({ memberIds: 1 });
    await db.collection("tasks").createIndex({ ownerId: 1, teamId: 1, status: 1 });
    await db.collection("tasks").createIndex({ assigneeId: 1, status: 1 });
    await db.collection("tasks").createIndex({ teamId: 1, status: 1 });
    await db.collection("tasks").createIndex({ dueDate: 1 });
    await db.collection("task_history").createIndex({ taskId: 1, timestamp: -1 });

    try {
        await db.command({
            collMod: 'tasks',
            validator: {
                $jsonSchema: {
                    bsonType: 'object',
                    required: ['title', 'status', 'ownerId', 'assigneeId', 'createdAt'],
                    properties: {
                        title: { bsonType: "string", minLength: 1, maxLength: 100 },
                        description: { bsonType: 'string' },
                        status: { enum: ["todo", "in_progress", "done"] },
                        ownerId: { bsonType: 'objectId' },
                        assigneeId: { bsonType: 'objectId' },
                        teamId: { bsonType: ["objectId", "null"] },
                        dueDate: { bsonType: ["date", "null"] },
                        createdAt: { bsonType: 'date' },
                        updatedAt: { bsonType: 'date' },
                    },
                },
            },
            validationLevel: 'strict',
            validationAction: 'error',
        });
        console.log('Validation schema applied to tasks');
    } catch(err) {
        console.warn('Could not apply validation schema (low stakes):', err.message);
    }

    console.log("MongoDB setup complete");
} finally {
    await client.close();
}