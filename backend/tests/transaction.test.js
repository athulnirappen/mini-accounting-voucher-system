import mongoose from 'mongoose';
import { beforeAll, describe, expect, it } from 'vitest';
import { withTransaction } from '../src/utils/withTransaction.js';

// Throwaway models: only here to prove transactions really commit and roll back.
const Probe = mongoose.model('TxProbe', new mongoose.Schema({ name: String }));
const Seq = mongoose.model('TxSeq', new mongoose.Schema({ _id: String, seq: Number }));

beforeAll(async () => {
  await Probe.createCollection();
  await Seq.createCollection();
});

describe('withTransaction()', () => {
  it('commits and returns the value of the work function', async () => {
    const result = await withTransaction(async (session) => {
      await Probe.create([{ name: 'a' }], { session });
      return 'done';
    });
    expect(result).toBe('done');
    expect(await Probe.countDocuments()).toBe(1);
  });

  it('rolls back every write when the work function throws', async () => {
    await expect(
      withTransaction(async (session) => {
        await Probe.insertMany([{ name: 'a' }, { name: 'b' }], { session });
        await Seq.create([{ _id: 'x', seq: 1 }], { session });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await Probe.countDocuments()).toBe(0);
    expect(await Seq.countDocuments()).toBe(0);
  });

  it('retries write conflicts: 10 parallel $inc on one doc give 1..10 with no gaps', async () => {
    await Seq.create({ _id: 'counter', seq: 0 });
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        withTransaction(async (session) => {
          const doc = await Seq.findOneAndUpdate(
            { _id: 'counter' },
            { $inc: { seq: 1 } },
            { returnDocument: 'after', session },
          );
          return doc.seq;
        }),
      ),
    );
    expect(results.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((await Seq.findById('counter')).seq).toBe(10);
  });
});
