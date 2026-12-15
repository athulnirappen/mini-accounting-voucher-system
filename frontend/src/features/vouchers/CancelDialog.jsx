import { useForm } from 'react-hook-form';
import { Alert, Button, Field } from '../../components/ui.jsx';
import { applyServerErrors } from '../../lib/forms.js';
import { toast } from '../../lib/toast.js';
import { useCancelVoucher } from './voucherQueries.js';

// Cancel needs a reason. The server adds reversal rows and keeps the originals; it
// refuses (409) while a receipt is linked to the invoice.
export function CancelDialog({ open, voucher, onClose }) {
  const cancel = useCancelVoucher();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { reason: '' } });

  if (!open) return null;

  const close = () => {
    reset();
    cancel.reset();
    onClose();
  };

  const onSubmit = handleSubmit(async ({ reason }) => {
    try {
      await cancel.mutateAsync({ id: voucher._id, version: voucher.version, reason });
      toast.success(`${voucher.number} cancelled. Reversal rows were added to the ledger.`);
      close();
    } catch (err) {
      const message = applyServerErrors(err, setError, ['reason']);
      if (message) setError('root', { message });
    }
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-title"
        onSubmit={onSubmit}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="card w-full max-w-md space-y-4 p-5"
      >
        <h2 id="cancel-title" className="text-base font-semibold text-slate-900">
          Cancel {voucher.number}?
        </h2>
        <p className="text-sm text-slate-600">
          Reversal rows are added to the ledger and the original rows stay, so the statement shows
          both. The number is not reused.
        </p>
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Reason" htmlFor="reason" error={errors.reason?.message}>
          <textarea
            id="reason"
            rows={3}
            autoFocus
            className={`input ${errors.reason ? 'input-error' : ''}`}
            {...register('reason', {
              required: 'Give a reason',
              validate: (v) => v.trim().length >= 3 || 'Give a reason (at least 3 characters)',
            })}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Keep it
          </Button>
          <Button type="submit" variant="danger" busy={isSubmitting}>
            Cancel voucher
          </Button>
        </div>
      </form>
    </div>
  );
}
