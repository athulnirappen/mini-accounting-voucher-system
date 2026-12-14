import { Controller } from 'react-hook-form';
import { AmountInput } from '../../components/AmountInput.jsx';
import { Field } from '../../components/ui.jsx';
import { useCashBankAccounts } from './voucherQueries.js';

// Receipt (RV) / Payment (PV): which cash or bank account, and how much
export function CashFields({ type, register, control, errors }) {
  const accounts = useCashBankAccounts();
  return (
    <div className="card grid gap-4 p-4 sm:grid-cols-2">
      <Field
        label={type === 'RV' ? 'Received into' : 'Paid from'}
        htmlFor="cashBankAccountId"
        error={errors.cashBankAccountId?.message}
      >
        <select
          id="cashBankAccountId"
          className={`input ${errors.cashBankAccountId ? 'input-error' : ''}`}
          aria-invalid={Boolean(errors.cashBankAccountId)}
          {...register('cashBankAccountId', { required: 'Choose a cash or bank account' })}
        >
          <option value="">Choose cash or bank</option>
          {accounts.data?.map((a) => (
            <option key={a._id} value={a._id}>
              {a.code} · {a.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Amount" htmlFor="amount" error={errors.amount?.message}>
        <Controller
          control={control}
          name="amount"
          rules={{ validate: (v) => (v !== null && v > 0) || 'Enter an amount above zero' }}
          render={({ field }) => (
            <AmountInput
              id="amount"
              invalid={Boolean(errors.amount)}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          )}
        />
      </Field>
    </div>
  );
}
