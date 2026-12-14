import mongoose from 'mongoose';

// Runs work(session) in one MongoDB transaction and returns its result.
// - The driver retries the whole function on TransientTransactionError (e.g. a write conflict
//   when two saves $inc the same counter) and on UnknownTransactionCommitResult.
// - Because it can run more than once, work() must only write through `session`
//   and must not have side effects outside the database.
// - Any thrown error aborts the transaction: every write inside it is undone.
export async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
  } finally {
    await session.endSession();
  }
}
