import { Link, useParams } from 'react-router';
import { Alert, Spinner } from '../../components/ui.jsx';
import { VoucherForm } from './VoucherFormPage.jsx';
import { useVoucher } from './voucherQueries.js';

// /vouchers/:id/edit: the same form, filled from the saved voucher
export function VoucherEditPage() {
  const { id } = useParams();
  const query = useVoucher(id);

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-500">
        <Spinner /> Loading voucher…
      </div>
    );
  }
  if (query.isError) return <Alert>{query.error.message}</Alert>;

  const { voucher } = query.data;
  if (voucher.status === 'Cancelled') {
    return (
      <Alert>
        A cancelled voucher cannot be edited.{' '}
        <Link to={`/vouchers/${id}`} className="font-medium underline">
          Back to the voucher
        </Link>
      </Alert>
    );
  }
  // key: a newer version (after a save elsewhere) starts a fresh form
  return <VoucherForm key={`${id}-${voucher.version}`} type={voucher.type} editing={voucher} />;
}
