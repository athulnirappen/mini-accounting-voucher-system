import { Field } from '../../components/ui.jsx';
import { partyTypeFor, VOUCHER_TYPES } from '../../lib/voucherForm.js';
import { useNextNumber, useParties } from './voucherQueries.js';

const fieldError = (errors, name) => errors[name]?.message;

// editing: the saved voucher. Its type is fixed (part of the number) and it keeps its number.
export function VoucherHeader({ type, onTypeChange, register, errors, date, editing = null }) {
  const partyType = partyTypeFor(type);
  const parties = useParties(partyType);
  const next = useNextNumber(editing ? null : type, date); // no peek when editing

  return (
    <div className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Voucher type" htmlFor="type">
        <select
          id="type"
          className="input"
          value={type}
          disabled={Boolean(editing)}
          onChange={(e) => onTypeChange(e.target.value)}
        >
          {VOUCHER_TYPES.map((t) => (
            <option key={t.code} value={t.code}>
              {t.code} · {t.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="Date"
        htmlFor="date"
        error={fieldError(errors, 'date') ?? (next.isError ? next.error.message : undefined)}
        hint={
          editing ? (
            editing.number ? (
              <>
                Keeps number <span className="font-mono text-slate-700">{editing.number}</span>{' '}
                (same financial year only)
              </>
            ) : (
              'A draft gets its number when it is posted'
            )
          ) : next.data?.number ? (
            <>
              Next number <span className="font-mono text-slate-700">{next.data.number}</span>{' '}
              (given on posting)
            </>
          ) : undefined
        }
      >
        <input
          id="date"
          type="date"
          className={`input ${errors.date ? 'input-error' : ''}`}
          aria-invalid={Boolean(errors.date)}
          {...register('date', { required: 'Choose a date' })}
        />
      </Field>

      {partyType && (
        <Field
          label={partyType === 'customer' ? 'Customer' : 'Supplier'}
          htmlFor="partyId"
          error={fieldError(errors, 'partyId')}
        >
          <select
            id="partyId"
            className={`input ${errors.partyId ? 'input-error' : ''}`}
            aria-invalid={Boolean(errors.partyId)}
            disabled={parties.isLoading}
            {...register('partyId', { required: `Choose a ${partyType}` })}
          >
            <option value="">{parties.isLoading ? 'Loading…' : `Choose a ${partyType}`}</option>
            {parties.data?.map((p) => (
              <option key={p._id} value={p._id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="Reference" htmlFor="reference" error={fieldError(errors, 'reference')}>
        <input
          id="reference"
          className="input"
          placeholder="e.g. PO-778"
          maxLength={100}
          {...register('reference')}
        />
      </Field>

      <div className="sm:col-span-2 lg:col-span-4">
        <Field label="Narration" htmlFor="narration" error={fieldError(errors, 'narration')}>
          <input id="narration" className="input" maxLength={500} {...register('narration')} />
        </Field>
      </div>
    </div>
  );
}
