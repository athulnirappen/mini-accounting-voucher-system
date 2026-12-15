import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useCan } from '../../app/useSession.js';
import { Modal } from '../../components/Modal.jsx';
import { Alert, Button, Field, PageHeader, Spinner } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { masterSavedText } from '../../lib/feedback.js';
import { applyServerErrors } from '../../lib/forms.js';
import { toast } from '../../lib/toast.js';
import { useMasterList, useMasterMutation } from './masterQueries.js';

const day = (d) => (d ? String(d).slice(0, 10) : '');

function Section({ title, subtitle, action, children }) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// A small create form in a modal: fields [{ name, label, type, rules, placeholder }]
function CreateDialog({ title, fields, path, toBody, onClose }) {
  const [banner, setBanner] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: Object.fromEntries(fields.map((f) => [f.name, ''])) });
  const create = useMasterMutation(path, (body) => api(path, { method: 'POST', body }));
  const submit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await create.mutateAsync(toBody(values));
      toast.success(masterSavedText(path, true));
      onClose();
    } catch (err) {
      setBanner(applyServerErrors(err, setError));
    }
  });
  return (
    <Modal title={title} onClose={onClose} busy={isSubmitting}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {fields.map((f, i) => (
          <Field
            key={f.name}
            label={f.label}
            htmlFor={f.name}
            error={errors[f.name]?.message}
            hint={f.hint}
          >
            <input
              id={f.name}
              type={f.type ?? 'text'}
              autoFocus={i === 0}
              placeholder={f.placeholder}
              className={`input ${errors[f.name] ? 'input-error' : ''}`}
              {...register(f.name, f.rules ?? { required: 'Required' })}
            />
          </Field>
        ))}
        {banner && <Alert>{banner}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={isSubmitting}>
            Create
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LockDate({ company, canManage }) {
  const [value, setValue] = useState(day(company.periodLockDate));
  const save = useMasterMutation('/company', (lockDate) =>
    api('/company/lock-date', { method: 'PATCH', body: { lockDate } }),
  );
  const changed = value !== day(company.periodLockDate);
  return (
    <Section
      title="Period lock date"
      subtitle="Vouchers dated on or before this date cannot be created, edited or cancelled."
    >
      <div className="flex flex-wrap items-end gap-2">
        <input
          type="date"
          aria-label="Lock date"
          className="input w-auto"
          value={value}
          disabled={!canManage}
          onChange={(e) => setValue(e.target.value)}
        />
        {canManage && (
          <>
            <Button
              busy={save.isPending}
              disabled={!changed}
              onClick={() => {
                save.mutate(value || null, {
                  onSuccess: () =>
                    toast.success(value ? `Lock date set to ${value}` : 'Lock date removed'),
                  onError: (err) => toast.error(err),
                });
              }}
            >
              Save
            </Button>
            {company.periodLockDate && (
              <Button variant="ghost" disabled={save.isPending} onClick={() => setValue('')}>
                Clear
              </Button>
            )}
          </>
        )}
        {!company.periodLockDate && !changed && (
          <span className="text-sm text-slate-500">No lock date set.</span>
        )}
      </div>
    </Section>
  );
}

function Branches({ canManage }) {
  const list = useMasterList('/branches');
  const [creating, setCreating] = useState(false);
  const update = useMasterMutation('/branches', ({ id, body }) =>
    api(`/branches/${id}`, { method: 'PATCH', body }),
  );
  return (
    <Section
      title="Branches"
      subtitle="The code is part of every voucher number (DXB-SI-2026-00001) and cannot change."
      action={canManage && <Button onClick={() => setCreating(true)}>New branch</Button>}
    >
      {list.isLoading ? (
        <Spinner />
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-1">Code</th>
              <th className="py-1">Name</th>
              <th className="py-1">Status</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.data.map((b) => (
              <tr key={b._id} className={b.isActive ? '' : 'text-slate-400'}>
                <td className="py-2 font-mono">{b.code}</td>
                <td className="py-2">{b.name}</td>
                <td className="py-2">{b.isActive ? 'Active' : 'Inactive'}</td>
                {canManage && (
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      className="text-sm font-medium text-teal-700 hover:underline"
                      onClick={() => {
                        update.mutate(
                          { id: b._id, body: { isActive: !b.isActive } },
                          {
                            onSuccess: () =>
                              toast.success(
                                `Branch ${b.code} ${b.isActive ? 'deactivated' : 'activated'}`,
                              ),
                            onError: (err) => toast.error(err),
                          },
                        );
                      }}
                    >
                      {b.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {creating && (
        <CreateDialog
          title="New branch"
          path="/branches"
          onClose={() => setCreating(false)}
          toBody={(v) => ({ code: v.code.trim().toUpperCase(), name: v.name.trim() })}
          fields={[
            {
              name: 'code',
              label: 'Code',
              placeholder: 'e.g. SHJ',
              hint: '2 to 6 letters or digits. Its number counters are created now.',
              rules: {
                required: 'Required',
                pattern: { value: /^[A-Za-z0-9]{2,6}$/, message: '2 to 6 letters or digits' },
              },
            },
            { name: 'name', label: 'Name', placeholder: 'e.g. Sharjah' },
          ]}
        />
      )}
    </Section>
  );
}

function FinancialYears({ canManage }) {
  const list = useMasterList('/financial-years');
  const [creating, setCreating] = useState(false);
  const update = useMasterMutation('/financial-years', ({ id, isClosed }) =>
    api(`/financial-years/${id}`, { method: 'PATCH', body: { isClosed } }),
  );
  return (
    <Section
      title="Financial years"
      subtitle="The year name is part of voucher numbers. A closed year takes no new vouchers or changes."
      action={canManage && <Button onClick={() => setCreating(true)}>New financial year</Button>}
    >
      {list.isLoading ? (
        <Spinner />
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-1">Name</th>
              <th className="py-1">From</th>
              <th className="py-1">To</th>
              <th className="py-1">Status</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.data.map((fy) => (
              <tr key={fy._id}>
                <td className="py-2 font-mono">{fy.name}</td>
                <td className="py-2">{day(fy.startDate)}</td>
                <td className="py-2">{day(fy.endDate)}</td>
                <td className="py-2">{fy.isClosed ? 'Closed' : 'Open'}</td>
                {canManage && (
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      className="text-sm font-medium text-teal-700 hover:underline"
                      onClick={() => {
                        update.mutate(
                          { id: fy._id, isClosed: !fy.isClosed },
                          {
                            onSuccess: () =>
                              toast.success(
                                `Financial year ${fy.name} ${fy.isClosed ? 'reopened' : 'closed'}`,
                              ),
                            onError: (err) => toast.error(err),
                          },
                        );
                      }}
                    >
                      {fy.isClosed ? 'Reopen' : 'Close'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {creating && (
        <CreateDialog
          title="New financial year"
          path="/financial-years"
          onClose={() => setCreating(false)}
          toBody={(v) => ({ name: v.name.trim(), startDate: v.startDate, endDate: v.endDate })}
          fields={[
            {
              name: 'name',
              label: 'Name',
              placeholder: 'e.g. 2028',
              hint: 'Used in voucher numbers',
            },
            { name: 'startDate', label: 'Start date', type: 'date' },
            { name: 'endDate', label: 'End date', type: 'date' },
          ]}
        />
      )}
    </Section>
  );
}

export function CompanyPage() {
  const canManage = useCan('master.manage');
  const company = useMasterList('/company');
  return (
    <>
      <PageHeader
        title={company.data?.name ?? 'Company'}
        subtitle={
          company.data
            ? `${company.data.code} · base currency ${company.data.baseCurrency}`
            : undefined
        }
      />
      {company.isError && <Alert>{company.error.message}</Alert>}
      <div className="space-y-4">
        {company.data && (
          <LockDate
            key={day(company.data.periodLockDate)}
            company={company.data}
            canManage={canManage}
          />
        )}
        <Branches canManage={canManage} />
        <FinancialYears canManage={canManage} />
      </div>
    </>
  );
}
