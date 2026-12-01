import { MongoClient, ObjectId } from 'mongodb';

export async function withDb(env, ctx, fn) {
    const client = new MongoClient(env.MONGODB_URI);
    try {
        await client.connect();
        return await fn(client.db(env.DB_NAME || 'tracker'));
    } finally {
        ctx.waitUntil(client.close());
    }
}