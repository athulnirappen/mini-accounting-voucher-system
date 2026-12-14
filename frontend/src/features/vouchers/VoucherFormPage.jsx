import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router';
import { useCan } from '../../app/useSession.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Alert, Button, PageHeader } from '../../components/ui.jsx';
import { applyServerErrors } from '../../lib/forms.js';
import { useEntryKeys } from '../../lib/keyboard.js';
import { formatMinor } from '../../lib/money.js';
import { useDebounced } from '../../lib/useDebounced.js';
import {
  createKeyKeeper,
  emptyForm,
  emptyLine,
  formFromVoucher,
  previewReady,
  todayIso,
  toRequestBody,
  typeLabel,
  VOUCHER_TYPES,
  voucherKind,
} from '../../lib/voucherForm.js';
import { liveTotals } from '../../lib/voucherMath.js';
import { CashFields } from './CashFields.jsx';
import { ItemLines } from './ItemLines.jsx';
import { JournalLines } from './JournalLines.jsx';
import { PostingPreview } from './PostingPreview.jsx';
import { TotalsPanel } from './TotalsPanel.jsx';
import { VoucherHeader } from './VoucherHeader.jsx';
import { useEditVoucher, usePostingPreview, useSaveVoucher } from './voucherQueries.js';

const TYPES = VOUCHER_TYPES.map((t) => t.code);

// /vouchers/new?type=SI. Changing the type changes the URL, which remounts the form
// (and asks "Discard changes?" first when something was typed).
export function VoucherFormPage() {
  const [params, setParams] = useSearchParams();
  const type = TYPES.includes(params.get('type')) ? params.get('type') : 'SI';
  return <VoucherForm key={type} type={type} onTypeChange={(t) => setParams({ type: t })} />;
}

// editing: the saved voucher (GET /vouchers/:id) when editing; absent for a new one
export function VoucherForm({ type, onTypeChange, editing = null }) {
  const kind = voucherKind(type);
  const canPost = useCan('voucher.post');
  const navigate = useNavigate();
  const formRef = useRef(null);
  const saving = useRef(false);
  const leaving = useRef(false); // set just before navigating away after a save
  const [keys] = useState(() => createKeyKeeper());
  const [banner, setBanner] = useState(null);
  const [saved, setSaved] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    defaultValues: editing ? formFromVoucher(editing) : emptyForm(type, todayIso()),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  const values = useWatch({ control });
  const totals = liveTotals(type, values);
  const previewBody = useDebounced(toRequestBody({ ...values, type }, 'posted'), 400);
  const preview = usePostingPreview(previewBody, previewReady(previewBody));

  // "Discard changes?" before leaving with unsaved input (in-app links, type change, Esc)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty &&
      !saving.current &&
      !leaving.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  // ...and before closing the tab or reloading
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const save = useSaveVoucher();
  const edit = useEditVoucher();
  const closeTo = editing ? `/vouchers/${editing._id}` : '/vouchers';

  const submit = (saveAs) => {
    if (saving.current) return; // a second Ctrl+S / click while saving does nothing
    // Nothing changed: no new version or audit entry, just go back to the voucher
    if (editing && !isDirty) {
      navigate(closeTo);
      return;
    }
    handleSubmit(
      async (formValues) => {
        saving.current = true;
        setBanner(null);
        setSaved(null);
        const body = toRequestBody(formValues, saveAs);
        try {
          if (editing) {
            // Same number, version + 1; If-Match refuses it if someone changed it meanwhile
            await edit.mutateAsync({ id: editing._id, version: editing.version, body });
            leaving.current = true;
            navigate(closeTo, { replace: true, state: { flash: 'Changes saved.' } });
            return;
          }
          const { voucher } = await save.mutateAsync({ body, idempotencyKey: keys.keyFor(body) });
          keys.reset();
          setSaved(voucher);
          reset(emptyForm(type, formValues.date)); // ready for the next one, same date
        } catch (err) {
          setBanner(applyServerErrors(err, setError));
        } finally {
          saving.current = false;
        }
      },
      () => setBanner('Some fields need attention.'),
    )();
  };

  // Editing keeps the status (a draft stays a draft); a new voucher posts if allowed
  const saveMode = editing
    ? editing.status === 'Draft'
      ? 'draft'
      : 'posted'
    : canPost
      ? 'posted'
      : 'draft';

  const addLine = () => {
    if (kind !== 'cash') append(emptyLine(kind)); // focuses the new line's first field
  };

  useEntryKeys(
    formRef,
    {
      onSave: () => submit(saveMode),
      onInsert: addLine,
      onEscape: () => navigate(closeTo),
    },
    blocker.state !== 'blocked',
  );

  const busy = isSubmitting || save.isPending || edit.isPending;

  return (
    <>
      <PageHeader
        title={
          editing
            ? `Edit ${typeLabel(type)} ${editing.number ?? '(draft)'}`
            : `New ${typeLabel(type)}`
        }
        subtitle="Enter = next field · Insert = new line · Ctrl+S = save · Esc = close"
      />

      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit(saveMode);
        }}
        className="space-y-4 pb-24"
      >
        {saved && (
          <Alert tone="info">
            {saved.status === 'Draft' ? (
              <>Saved as a draft (drafts get a number when they are posted).</>
            ) : (
              <>
                Posted <span className="font-mono font-medium">{saved.number}</span> for{' '}
                <span className="num font-medium">{formatMinor(saved.totals?.total)}</span>.
              </>
            )}{' '}
            <Link to={`/vouchers/${saved._id}`} className="font-medium underline">
              View it
            </Link>{' '}
            or enter the next one.
          </Alert>
        )}
        {banner && <Alert>{banner}</Alert>}

        <VoucherHeader
          type={type}
          onTypeChange={onTypeChange}
          register={register}
          errors={errors}
          date={values.date}
          editing={editing}
        />

        {kind === 'item' && (
          <ItemLines
            fields={fields}
            register={register}
            control={control}
            errors={errors}
            setValue={setValue}
            computed={totals.lines}
            onAdd={addLine}
            onRemove={remove}
          />
        )}
        {kind === 'journal' && (
          <JournalLines
            fields={fields}
            register={register}
            control={control}
            errors={errors}
            totals={totals}
            onAdd={addLine}
            onRemove={remove}
          />
        )}
        {kind === 'cash' && (
          <CashFields type={type} register={register} control={control} errors={errors} />
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <PostingPreview query={preview} ready={previewReady(previewBody)} />
          </div>
          {kind === 'item' && <TotalsPanel totals={totals} />}
          {kind !== 'item' && (
            <div className="card flex items-center justify-between p-4 text-base font-semibold text-slate-900">
              <span>Total</span>
              <span className="num">{formatMinor(totals.total)}</span>
            </div>
          )}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-60">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => navigate(closeTo)} data-skip-enter>
              Close
            </Button>
            {editing ? (
              <Button type="submit" busy={busy} data-skip-enter>
                Save changes <kbd className="rounded bg-white/20 px-1 text-[10px]">Ctrl+S</kbd>
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  busy={busy}
                  onClick={() => submit('draft')}
                  data-skip-enter
                >
                  Save draft
                </Button>
                {canPost && (
                  <Button type="submit" busy={busy} data-skip-enter>
                    Save &amp; post{' '}
                    <kbd className="rounded bg-white/20 px-1 text-[10px]">Ctrl+S</kbd>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Discard changes?"
        message="This voucher has not been saved. If you leave now, what you typed is lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </>
  );
}
