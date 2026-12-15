import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { Modal } from '../../components/Modal.jsx';
import { Alert, Button, Field, PageHeader, Spinner } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { toast } from '../../lib/toast.js';
import { applyServerErrors } from '../../lib/forms.js';
import { branchRolesBody, patchBody } from '../../lib/masterForms.js';
import { useMasterList, useMasterMutation } from '../masters/masterQueries.js';

// One role per branch: a user can be Accountant in DXB and Viewer in AUH.
function BranchRolesEditor({ control, register, branches, roles }) {
  const { fields, append, remove } = useFieldArray({ control, name: 'branchRoles' });
  return (
    <div>
      <p className="label">Role in each branch</p>
      <div className="space-y-2">
        {fields.map((f, i) => (
          <div key={f.id} className="flex gap-2">
            <select
              aria-label={`Branch ${i + 1}`}
              className="input"
              {...register(`branchRoles.${i}.branchId`)}
            >
              <option value="">Branch</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>
            <select
              aria-label={`Role ${i + 1}`}
              className="input"
              {...register(`branchRoles.${i}.roleId`)}
            >
              <option value="">Role</option>
              {roles.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`Remove branch ${i + 1}`}
              className="rounded px-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
              onClick={() => remove(i)}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <Button variant="ghost" className="mt-1" onClick={() => append({ branchId: '', roleId: '' })}>
        + Add branch
      </Button>
    </div>
  );
}

const rowsOf = (user) =>
  (user?.branchRoles ?? []).map((br) => ({
    branchId: String(br.branchId),
    roleId: String(br.roleId),
  }));

function UserDialog({ user, branches, roles, onClose }) {
  const [banner, setBanner] = useState(null);
  const initial = {
    name: user?.name ?? '',
    email: user?.email ?? '',
    password: '',
    isActive: user?.isActive ?? true,
    branchRoles: user ? rowsOf(user) : [{ branchId: '', roleId: '' }],
  };
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: initial });
  const create = useMasterMutation('/users', (body) => api('/users', { method: 'POST', body }));
  const patch = useMasterMutation('/users', (body) =>
    api(`/users/${user._id}`, { method: 'PATCH', body }),
  );
  const setRoles = useMasterMutation('/users', (body) =>
    api(`/users/${user._id}/branch-roles`, { method: 'PUT', body }),
  );

  const submit = handleSubmit(async (values) => {
    setBanner(null);
    const roles = branchRolesBody(values.branchRoles);
    if (!roles.ok) return setBanner(roles.message);
    try {
      if (!user) {
        await create.mutateAsync({
          name: values.name.trim(),
          email: values.email.trim(),
          password: values.password,
          branchRoles: roles.branchRoles,
        });
      } else {
        const body = patchBody(initial, values, ['name', 'isActive']);
        if (values.password) body.password = values.password;
        if (Object.keys(body).length > 0) await patch.mutateAsync(body);
        if (JSON.stringify(roles.branchRoles) !== JSON.stringify(rowsOf(user))) {
          await setRoles.mutateAsync({ branchRoles: roles.branchRoles });
        }
      }
      toast.success(
        user ? `${values.name.trim()} updated` : `${values.name.trim()} can now log in`,
      );
      onClose();
    } catch (err) {
      setBanner(applyServerErrors(err, setError));
    }
  });

  return (
    <Modal
      title={user ? `Edit ${user.name}` : 'New user'}
      onClose={onClose}
      busy={isSubmitting}
      wide
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="name" error={errors.name?.message}>
            <input
              id="name"
              autoFocus
              className="input"
              {...register('name', { required: 'Required' })}
            />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <input
              id="email"
              type="email"
              className="input"
              disabled={Boolean(user)}
              {...register('email', { required: 'Required' })}
            />
          </Field>
          <Field
            label={user ? 'New password' : 'Password'}
            htmlFor="password"
            error={errors.password?.message}
            hint={
              user
                ? 'Leave empty to keep it. Changing it signs the user out.'
                : 'At least 8 characters'
            }
          >
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              className="input"
              {...register('password', {
                validate: (v) => (user && v === '') || v.length >= 8 || 'At least 8 characters',
              })}
            />
          </Field>
          {user && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
              <input type="checkbox" {...register('isActive')} />
              Active{' '}
              <span className="text-xs text-slate-500">(deactivating signs the user out)</span>
            </label>
          )}
        </div>
        <BranchRolesEditor
          control={control}
          register={register}
          branches={branches}
          roles={roles}
        />
        {banner && <Alert>{banner}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={isSubmitting}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function UsersPage() {
  const users = useMasterList('/users', { limit: 200 });
  const branches = useMasterList('/branches');
  const roles = useMasterList('/roles');
  const [editing, setEditing] = useState(undefined);
  const ready = branches.data && roles.data;

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Changes apply on the user's next request; no new login needed."
        actions={
          <Button disabled={!ready} onClick={() => setEditing(null)}>
            New user
          </Button>
        }
      />
      {users.isError && <Alert>{users.error.message}</Alert>}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role per branch</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.isLoading ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center">
                  <Spinner />
                </td>
              </tr>
            ) : (
              users.data?.data.map((u) => (
                <tr key={u._id} className={u.isActive ? '' : 'text-slate-400'}>
                  <td className="px-3 py-2 font-medium">{u.name}</td>
                  <td className="px-3 py-2">{u.email}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {u.branchRoles.map((br) => (
                        <span
                          key={String(br.branchId)}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                        >
                          <span className="font-mono">{br.branchCode}</span> · {br.roleName}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2">{u.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      disabled={!ready}
                      className="text-sm font-medium text-teal-700 hover:underline"
                      onClick={() => setEditing(u)}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {editing !== undefined && ready && (
        <UserDialog
          user={editing}
          branches={branches.data.data}
          roles={roles.data.data}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
