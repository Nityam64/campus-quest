import mongoose from "mongoose";

let memoryServer: { stop: () => Promise<boolean | void>; getUri: () => string } | null = null;

export async function connectDB(uri?: string): Promise<string> {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection.host;
  }

  let targetUri = uri || process.env.MONGODB_ATLAS_URI || process.env.MONGODB_URI;

  if (process.env.USE_IN_MEMORY_DB === "true" || !targetUri || targetUri.includes("<username>")) {
    if (process.env.USE_IN_MEMORY_DB === "true") {
      const { MongoMemoryServer } = await import("mongodb-memory-server");
      const srv = await MongoMemoryServer.create();
      memoryServer = srv;
      targetUri = srv.getUri();
      console.log("[db] Using in-memory MongoDB for local dev/testing at", targetUri);
    } else if (targetUri?.includes("<username>")) {
      targetUri = undefined;
    }
  }

  if (!targetUri) {
    throw new Error(
      "MONGODB_ATLAS_URI (or MONGODB_URI) is required. Set it in .env or pass USE_IN_MEMORY_DB=true for isolated tests."
    );
  }

  const isSrv = targetUri.startsWith("mongodb+srv://");
  const tlsEnabled =
    process.env.MONGODB_TLS_ENABLED !== undefined
      ? process.env.MONGODB_TLS_ENABLED === "true"
      : isSrv;

  try {
    await mongoose.connect(targetUri, {
      dbName: process.env.MONGODB_DB_NAME || "campusquest",
      appName: process.env.MONGODB_APP_NAME || "campusquest-api",
      maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE || 50),
      minPoolSize: Number(process.env.MONGODB_MIN_POOL_SIZE || 5),
      connectTimeoutMS: Number(process.env.MONGODB_CONNECT_TIMEOUT_MS || 10000),
      serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS || 10000),
      retryWrites: true,
      w: "majority",
      ...(tlsEnabled ? { tls: true } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Authentication failed") || msg.includes("bad auth")) {
      throw new Error(`[db] MongoDB Atlas authentication failed. Check username/password in MONGODB_ATLAS_URI.`);
    }
    if (msg.includes("ENOTFOUND") || msg.includes("ECONNREFUSED") || msg.includes("Server selection timed out")) {
      throw new Error(
        `[db] MongoDB Atlas network/timeout error (${msg}). Verify cluster host and IP allowlist in Atlas.`
      );
    }
    throw err;
  }

  return targetUri;
}

export async function syncAllIndexes(): Promise<void> {
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes())
  );
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
