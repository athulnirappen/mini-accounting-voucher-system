import { Controller, useWatch } from 'react-hook-form';
import { AmountInput } from '../../components/AmountInput.jsx';
import { Button } from '../../components/ui.jsx';
import { formatMinor } from '../../lib/money.js';
import { useAccounts, useParties } from './voucherQueries.js';

const lineError = (errors, i, key) => errors.lines?.[i]?.[key]?.message;

// Customers / Suppliers rows need a party (the server posts them to the control account
// plus partyId); other accounts do not take one.
function PartyCell({ register, i, partyType, error }) {
  const parties = useParties(partyType);
  if (!partyType) return <span className="block px-3 py-2 text-xs text-slate-400">—</span>;
  return (
    <select
      aria-label={`Line ${i + 1} party`}
      className={`input ${error ? 'input-error' : ''}`}
      {...register(`lines.${i}.partyId`, { required: `Choose a ${partyType}` })}
    >
      <option value="">Choose a {partyType}</option>
      {parties.data?.map((p) => (
        <option key={p._id} value={p._id}>
          {p.code} · {p.name}
        </option>
      ))}
    </select>
  );
}

export function JournalLines({ fields, register, control, errors, totals, onAdd, onRemove }) {
  const accounts = useAccounts();
  const lines = useWatch({ control, name: 'lines' }) ?? [];
  const accountById = new Map((accounts.data ?? []).map((a) => [a._id, a]));

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-8 px-2 py-2">#</th>
              <th className="w-56 px-1.5 py-2">Account</th>
              <th className="w-52 px-1.5 py-2">Party</th>
              <th className="px-1.5 py-2">Narration</th>
              <th className="w-36 px-1.5 py-2 text-right">Debit (Dr)</th>
              <th className="w-36 px-1.5 py-2 text-right">Credit (Cr)</th>
              <th className="w-10 px-1.5 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fields.map((field, i) => {
              const partyType = accountById.get(lines[i]?.accountId)?.partyType ?? null;
              return (
                <tr key={field.id}>
                  <td className="px-2 py-3 align-top text-slate-400">{i + 1}</td>
                  <td className="px-1.5 py-1.5 align-top">
                    <select
                      aria-label={`Line ${i + 1} account`}
                      className={`input ${lineError(errors, i, 'accountId') ? 'input-error' : ''}`}
                      {...register(`lines.${i}.accountId`, { required: 'Choose an account' })}
                    >
                      <option value="">Choose an account</option>
                      {accounts.data?.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.code} · {a.name}
                        </option>
                      ))}
                    </select>
                    {lineError(errors, i, 'accountId') && (
                      <p role="alert" className="mt-0.5 text-xs text-red-600">
                        {lineError(errors, i, 'accountId')}
                      </p>
                    )}
                  </td>
                  <td className="px-1.5 py-1.5 align-top">
                    <PartyCell
                      register={register}
                      i={i}
                      partyType={partyType}
                      error={lineError(errors, i, 'partyId')}
                    />
                    {lineError(errors, i, 'partyId') && (
                      <p role="alert" className="mt-0.5 text-xs text-red-600">
                        {lineError(errors, i, 'partyId')}
                      </p>
                    )}
                  </td>
                  <td className="px-1.5 py-1.5 align-top">
                    <input
                      aria-label={`Line ${i + 1} narration`}
                      className="input"
                      maxLength={200}
                      {...register(`lines.${i}.narration`)}
                    />
                  </td>
                  {['debit', 'credit'].map((side) => (
                    <td key={side} className="px-1.5 py-1.5 align-top">
                      <Controller
                        control={control}
                        name={`lines.${i}.${side}`}
                        render={({ field: f }) => (
                          <AmountInput
                            aria-label={`Line ${i + 1} ${side}`}
                            invalid={Boolean(lineError(errors, i, side))}
                            value={f.value}
                            onChange={f.onChange}
                            onBlur={f.onBlur}
                            ref={f.ref}
                          />
                        )}
                      />
                      {lineError(errors, i, side) && (
                        <p role="alert" className="mt-0.5 text-xs text-red-600">
                          {lineError(errors, i, side)}
                        </p>
                      )}
                    </td>
                  ))}
                  <td className="px-1.5 py-1.5 align-top">
                    <button
                      type="button"
                      data-skip-enter
                      tabIndex={-1}
                      aria-label={`Remove line ${i + 1}`}
                      className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      disabled={fields.length <= 2}
                      onClick={() => onRemove(i)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-medium">
            <tr>
              <td colSpan={4} className="px-3 py-2 text-right text-slate-600">
                Totals
              </td>
              <td className="num px-3 py-2 text-right">{formatMinor(totals.debit)}</td>
              <td className="num px-3 py-2 text-right">{formatMinor(totals.credit)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
        <Button variant="ghost" onClick={onAdd}>
          + Add line{' '}
          <kbd className="ml-1 rounded border border-slate-300 px-1 text-[10px] text-slate-500">
            Ins
          </kbd>
        </Button>
        {totals.balanced ? (
          <span className="text-sm font-medium text-emerald-700">Balanced: Dr = Cr</span>
        ) : (
          <span role="status" className="text-sm font-medium text-amber-700">
            {totals.debit === 0 && totals.credit === 0
              ? 'Enter debits and credits'
              : `Not balanced: difference ${formatMinor(Math.abs(totals.difference))} ${totals.difference > 0 ? 'more Dr' : 'more Cr'}`}
          </span>
        )}
        {(errors.lines?.message || errors.lines?.root?.message) && (
          <p role="alert" className="w-full text-sm text-red-600">
            {errors.lines.message ?? errors.lines.root.message}
          </p>
        )}
      </div>
    </div>
  );
}
