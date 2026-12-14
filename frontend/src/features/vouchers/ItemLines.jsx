import { Controller } from 'react-hook-form';
import { AmountInput } from '../../components/AmountInput.jsx';
import { Button } from '../../components/ui.jsx';
import { formatMinor } from '../../lib/money.js';
import { useItems } from './voucherQueries.js';

const lineError = (errors, i, key) => errors.lines?.[i]?.[key]?.message;

function Cell({ error, children, className = '' }) {
  return (
    <td className={`px-1.5 py-1.5 align-top ${className}`}>
      {children}
      {error && (
        <p role="alert" className="mt-0.5 text-xs text-red-600">
          {error}
        </p>
      )}
    </td>
  );
}

// The editable line grid for SI / PI / CN / DN. Net, VAT and Total are live (same
// rounding as the server); the server recomputes them on save.
export function ItemLines({
  fields,
  register,
  control,
  errors,
  setValue,
  computed,
  onAdd,
  onRemove,
}) {
  const items = useItems();
  const byId = new Map((items.data ?? []).map((it) => [it._id, it]));

  // Picking an item fills its name, price and VAT %; the user can still change them.
  const pickItem = (i, itemId) => {
    const item = byId.get(itemId);
    if (!item) return;
    setValue(`lines.${i}.description`, item.name, { shouldDirty: true });
    setValue(`lines.${i}.rate`, item.price, { shouldDirty: true });
    setValue(`lines.${i}.vatPct`, String(item.vatPct), { shouldDirty: true });
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-8 px-2 py-2">#</th>
              <th className="w-48 px-1.5 py-2">Item</th>
              <th className="px-1.5 py-2">Description</th>
              <th className="w-20 px-1.5 py-2 text-right">Qty</th>
              <th className="w-32 px-1.5 py-2 text-right">Rate</th>
              <th className="w-20 px-1.5 py-2 text-right">Disc %</th>
              <th className="w-20 px-1.5 py-2 text-right">VAT %</th>
              <th className="w-28 px-1.5 py-2 text-right">Net</th>
              <th className="w-24 px-1.5 py-2 text-right">VAT</th>
              <th className="w-28 px-1.5 py-2 text-right">Total</th>
              <th className="w-10 px-1.5 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fields.map((field, i) => {
              const c = computed[i] ?? {};
              const itemReg = register(`lines.${i}.itemId`);
              return (
                <tr key={field.id}>
                  <td className="px-2 py-3 align-top text-slate-400">{i + 1}</td>
                  <Cell error={lineError(errors, i, 'itemId')}>
                    <select
                      aria-label={`Line ${i + 1} item`}
                      className="input"
                      {...itemReg}
                      onChange={(e) => {
                        itemReg.onChange(e);
                        pickItem(i, e.target.value);
                      }}
                    >
                      <option value="">Free text</option>
                      {items.data?.map((it) => (
                        <option key={it._id} value={it._id}>
                          {it.code} · {it.name}
                        </option>
                      ))}
                    </select>
                  </Cell>
                  <Cell error={lineError(errors, i, 'description')}>
                    <input
                      aria-label={`Line ${i + 1} description`}
                      className="input"
                      maxLength={200}
                      {...register(`lines.${i}.description`)}
                    />
                  </Cell>
                  <Cell error={lineError(errors, i, 'qty')}>
                    <input
                      aria-label={`Line ${i + 1} quantity`}
                      inputMode="decimal"
                      className={`input num text-right ${lineError(errors, i, 'qty') ? 'input-error' : ''}`}
                      {...register(`lines.${i}.qty`, {
                        required: 'Required',
                        pattern: { value: /^\d+(\.\d{1,3})?$/, message: 'Up to 3 decimals' },
                        validate: (v) => Number(v) > 0 || 'Above zero',
                      })}
                    />
                  </Cell>
                  <Cell error={lineError(errors, i, 'rate')}>
                    <Controller
                      control={control}
                      name={`lines.${i}.rate`}
                      render={({ field: f }) => (
                        <AmountInput
                          aria-label={`Line ${i + 1} rate`}
                          invalid={Boolean(lineError(errors, i, 'rate'))}
                          value={f.value}
                          onChange={f.onChange}
                          onBlur={f.onBlur}
                          ref={f.ref}
                        />
                      )}
                    />
                  </Cell>
                  <Cell error={lineError(errors, i, 'discountPct')}>
                    <input
                      aria-label={`Line ${i + 1} discount percent`}
                      inputMode="decimal"
                      className="input num text-right"
                      placeholder="0"
                      {...register(`lines.${i}.discountPct`, {
                        validate: (v) =>
                          v === '' || (Number(v) >= 0 && Number(v) <= 100) || '0 to 100',
                      })}
                    />
                  </Cell>
                  <Cell error={lineError(errors, i, 'vatPct')}>
                    <input
                      aria-label={`Line ${i + 1} VAT percent`}
                      inputMode="decimal"
                      className="input num text-right"
                      placeholder="0"
                      {...register(`lines.${i}.vatPct`, {
                        validate: (v) =>
                          v === '' || (Number(v) >= 0 && Number(v) <= 100) || '0 to 100',
                      })}
                    />
                  </Cell>
                  <td className="num px-1.5 py-3 text-right align-top text-slate-700">
                    {formatMinor(c.net ?? 0)}
                  </td>
                  <td className="num px-1.5 py-3 text-right align-top text-slate-700">
                    {formatMinor(c.vat ?? 0)}
                  </td>
                  <td className="num px-1.5 py-3 text-right align-top font-medium text-slate-900">
                    {formatMinor(c.total ?? 0)}
                  </td>
                  <td className="px-1.5 py-1.5 align-top">
                    <button
                      type="button"
                      data-skip-enter
                      tabIndex={-1}
                      aria-label={`Remove line ${i + 1}`}
                      className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      disabled={fields.length === 1}
                      onClick={() => onRemove(i)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
        <Button variant="ghost" onClick={onAdd}>
          + Add line{' '}
          <kbd className="ml-1 rounded border border-slate-300 px-1 text-[10px] text-slate-500">
            Ins
          </kbd>
        </Button>
        {(errors.lines?.message || errors.lines?.root?.message) && (
          <p role="alert" className="text-sm text-red-600">
            {errors.lines.message ?? errors.lines.root.message}
          </p>
        )}
      </div>
    </div>
  );
}
