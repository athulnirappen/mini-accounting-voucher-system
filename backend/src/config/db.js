import mongoose from 'mongoose';

// Connects to MongoDB. The app keeps running if this fails, so /api/health can report the problem.
export async function connectDb(uri) {
  if (!uri) {
    console.warn('[db] MONGODB_URI is not set; skipping connection');
    return false;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log('[db] connected');
    return true;
  } catch (err) {
    console.error('[db] connection failed:', err.message);
    return false;
  }
}

// mongoose.connection.readyState: 0 disconnected, 1 connected, 2 connecting, 3 disconnecting
export function dbStatus() {
  return ['disconnected', 'connected', 'connecting', 'disconnecting'][
    mongoose.connection.readyState
  ];
}
