import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '../../lib/api.js';
import { masterSavedText } from '../../lib/feedback.js';
import { applyServerErrors } from '../../lib/forms.js';
import { patchBody } from '../../lib/masterForms.js';
import { toast } from '../../lib/toast.js';

// '/parties' -> 'parties': the cache key root, shared with the voucher form's pickers,
// so a new party shows up there at once.
const rootOf = (path) => path.split('/')[1];

export const useMasterList = (path, query = {}) =>
  useQuery({
    queryKey: [rootOf(path), 'list', query],
    queryFn: ({ signal }) => api(path, { query, signal }),
    placeholderData: keepPreviousData,
  });

export function useMasterMutation(path, mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [rootOf(path)] });
    },
  });
}

// Create (POST) or update (PATCH with only the changed fields) one master record.
//   row: the record being edited, or null for a new one
//   toForm(row) -> form values; toBody(values) -> create body; editable: PATCH fields
export function useMasterForm({ path, row, toForm, toBody, editable, onDone }) {
  const [banner, setBanner] = useState(null);
  const initial = toForm(row ?? undefined);
  const form = useForm({ defaultValues: initial });
  const mutation = useMasterMutation(path, (body) =>
    row
      ? api(`${path}/${row._id}`, { method: 'PATCH', body })
      : api(path, { method: 'POST', body }),
  );

  const submit = form.handleSubmit(async (values) => {
    setBanner(null);
    const body = row ? patchBody(initial, values, editable) : toBody(values);
    if (row && Object.keys(body).length === 0) return onDone(); // nothing changed
    try {
      await mutation.mutateAsync(body);
      toast.success(masterSavedText(path, !row));
      onDone();
    } catch (err) {
      setBanner(applyServerErrors(err, form.setError));
    }
  });

  return { ...form, submit, banner, busy: form.formState.isSubmitting };
}
