import { Controller } from 'react-hook-form';
import { AmountInput } from '../../components/AmountInput.jsx';
import { Alert, Button, Field } from '../../components/ui.jsx';
import {
  ACCOUNT_EDITABLE,
  ITEM_EDITABLE,
  PARTY_EDITABLE,
  accountBody,
  accountForm,
  itemBody,
  itemForm,
  partyBody,
  partyForm,
} from '../../lib/masterForms.js';
import { useMasterForm, useMasterList } from './masterQueries.js';

const GROUPS = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'];

function Footer({ busy, onCancel, banner }) {
  return (
    <>
      {banner && <Alert>{banner}</Alert>}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          Save
        </Button>
      </div>
    </>
  );
}

function TextField({ form, name, label, rules, ...props }) {
  const error = form.formState.errors[name]?.message;
  return (
    <Field label={label} htmlFor={name} error={error}>
      <input
        id={name}
        className={`input ${error ? 'input-error' : ''}`}
        aria-invalid={Boolean(error)}
        {...form.register(name, rules)}
        {...props}
      />
    </Field>
  );
}

function ActiveCheckbox({ form, disabled, hint }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" disabled={disabled} {...form.register('isActive')} />
      Active {hint && <span className="text-xs text-slate-500">({hint})</span>}
    </label>
  );
}

const required = { required: 'Required' };

// System accounts (Cash, Customers, Sales, ...) are used by posting: their group, cash/bank
// flag and active state are fixed. The server refuses those changes too (422).
export function AccountForm({ row, onDone }) {
  const form = useMasterForm({
    path: '/accounts',
    row,
    toForm: accountForm,
    toBody: accountBody,
    editable: ACCOUNT_EDITABLE,
    onDone,
  });
  const system = Boolean(row?.isSystem);
  return (
    <form onSubmit={form.submit} noValidate className="space-y-4">
      {system && <Alert tone="info">A system account: only its code and name can change.</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField form={form} name="code" label="Code" rules={required} autoFocus />
        <div className="sm:col-span-2">
          <TextField form={form} name="name" label="Name" rules={required} />
        </div>
      </div>
      <Field label="Group" htmlFor="group" error={form.formState.errors.group?.message}>
        <select id="group" className="input" disabled={system} {...form.register('group')}>
          {GROUPS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" disabled={system} {...form.register('isCashBank')} />
        Cash or bank account (offered on receipts and payments)
      </label>
      {row && <ActiveCheckbox form={form} disabled={system} />}
      <Footer busy={form.busy} onCancel={onDone} banner={form.banner} />
    </form>
  );
}

export function PartyForm({ row, onDone }) {
  const form = useMasterForm({
    path: '/parties',
    row,
    toForm: partyForm,
    toBody: partyBody,
    editable: PARTY_EDITABLE,
    onDone,
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={form.submit} noValidate className="space-y-4">
      <Field
        label="Type"
        htmlFor="type"
        hint={
          row
            ? 'A customer never becomes a supplier (its ledger rows sit on Customers).'
            : undefined
        }
      >
        <select id="type" className="input" disabled={Boolean(row)} {...form.register('type')}>
          <option value="customer">Customer</option>
          <option value="supplier">Supplier</option>
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField form={form} name="code" label="Code" rules={required} autoFocus />
        <div className="sm:col-span-2">
          <TextField form={form} name="name" label="Name" rules={required} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Credit limit" htmlFor="creditLimit" error={errors.creditLimit?.message}>
          <Controller
            control={form.control}
            name="creditLimit"
            render={({ field }) => (
              <AmountInput
                id="creditLimit"
                invalid={Boolean(errors.creditLimit)}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </Field>
        <TextField form={form} name="trn" label="TRN (tax number)" maxLength={30} />
        <TextField form={form} name="phone" label="Phone" maxLength={30} />
        <TextField form={form} name="email" label="Email" type="email" />
      </div>
      {row && <ActiveCheckbox form={form} hint="inactive parties are hidden from new vouchers" />}
      <Footer busy={form.busy} onCancel={onDone} banner={form.banner} />
    </form>
  );
}

export function ItemForm({ row, onDone }) {
  const form = useMasterForm({
    path: '/items',
    row,
    toForm: itemForm,
    toBody: itemBody,
    editable: ITEM_EDITABLE,
    onDone,
  });
  const taxes = useMasterList('/taxes');
  const errors = form.formState.errors;
  return (
    <form onSubmit={form.submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField form={form} name="code" label="Code" rules={required} autoFocus />
        <div className="sm:col-span-2">
          <TextField form={form} name="name" label="Name" rules={required} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Price" htmlFor="price" error={errors.price?.message}>
          <Controller
            control={form.control}
            name="price"
            rules={{ validate: (v) => v !== null || 'Enter a price' }}
            render={({ field }) => (
              <AmountInput
                id="price"
                invalid={Boolean(errors.price)}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </Field>
        <Field
          label="VAT"
          htmlFor="taxId"
          error={errors.taxId?.message}
          hint="The VAT % comes from the tax"
        >
          <select
            id="taxId"
            className={`input ${errors.taxId ? 'input-error' : ''}`}
            {...form.register('taxId', { required: 'Choose a tax' })}
          >
            <option value="">Choose a tax</option>
            {taxes.data?.data.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} ({t.rate}%)
              </option>
            ))}
          </select>
        </Field>
      </div>
      {row && <ActiveCheckbox form={form} />}
      <Footer busy={form.busy} onCancel={onDone} banner={form.banner} />
    </form>
  );
}

// Taxes can only be added (an item copies the rate when it is saved)
export function TaxForm({ onDone }) {
  const form = useMasterForm({
    path: '/taxes',
    row: null,
    toForm: () => ({ name: '', rate: '' }),
    toBody: (v) => ({ name: v.name.trim(), rate: Number(v.rate) }),
    editable: [],
    onDone,
  });
  return (
    <form onSubmit={form.submit} noValidate className="space-y-4">
      <TextField
        form={form}
        name="name"
        label="Name"
        rules={required}
        autoFocus
        placeholder="e.g. VAT 5%"
      />
      <TextField
        form={form}
        name="rate"
        label="Rate %"
        inputMode="decimal"
        rules={{
          required: 'Required',
          validate: (v) => (Number(v) >= 0 && Number(v) <= 100) || '0 to 100',
        }}
      />
      <Footer busy={form.busy} onCancel={onDone} banner={form.banner} />
    </form>
  );
}
