import { toCsv } from '../../utils/csv.js';
import { toXlsx } from '../../utils/xlsx.js';
import { isoFromDate } from '../../utils/zodTypes.js';

// Turns a report (as returned by report.service.js) into a flat table for CSV / Excel.
// Money stays in fils here; the writers format it with 2 decimals.

const text = (label, width) => ({ label, type: 'text', width });
const money = (label) => ({ label, type: 'money', width: 15 });
const day = (d) => isoFromDate(new Date(d));

const TABLES = {
  statement: (r) => {
    const withBranch = r.branch === 'all';
    const columns = [
      text('Date', 12),
      ...(withBranch ? [text('Branch', 8)] : []),
      text('Voucher', 20),
      text('Type', 6),
      text('Narration', 30),
      money('Debit'),
      money('Credit'),
      money('Balance'),
    ];
    const line = (date, branch, voucher, type, narration, dr, cr, bal) =>
      withBranch
        ? [date, branch, voucher, type, narration, dr, cr, bal]
        : [date, voucher, type, narration, dr, cr, bal];
    return {
      title: `Statement ${(r.account ?? r.party).name}`,
      columns,
      rows: [
        line('', '', 'Opening balance', '', '', null, null, r.opening),
        ...r.rows.map((x) =>
          line(
            day(x.date),
            x.branchCode,
            x.voucherNumber,
            x.voucherType,
            x.isReversal ? `Reversal ${x.narration}`.trim() : x.narration,
            x.debit,
            x.credit,
            x.balance,
          ),
        ),
        line('', '', 'Closing balance', '', '', null, null, r.closing),
      ],
    };
  },

  'day-book': (r) => ({
    title: 'Day Book',
    columns: [
      text('Date', 12),
      text('Branch', 8),
      text('Voucher', 20),
      text('Type', 6),
      text('Account', 22),
      text('Party', 24),
      text('Narration', 30),
      money('Debit'),
      money('Credit'),
    ],
    rows: [
      ...r.rows.map((x) => [
        day(x.date),
        x.branchCode,
        x.voucherNumber,
        x.voucherType,
        x.accountName,
        x.partyName,
        x.narration,
        x.debit,
        x.credit,
      ]),
      ['', '', 'Total', '', '', '', '', r.totals.debit, r.totals.credit],
    ],
  }),

  'trial-balance': (r) => ({
    title: `Trial Balance ${r.asOf}`,
    columns: [
      text('Code', 8),
      text('Account', 26),
      text('Group', 10),
      money('Debit'),
      money('Credit'),
    ],
    rows: [
      ...r.rows.map((x) => [x.code, x.name, x.group, x.balanceDebit, x.balanceCredit]),
      ['', 'Total', '', r.totals.balanceDebit, r.totals.balanceCredit],
    ],
  }),

  'profit-loss': (r) => ({
    title: `Profit and Loss ${r.from} to ${r.to}`,
    columns: [text('Section', 10), text('Code', 8), text('Account', 26), money('Amount')],
    rows: [
      ...r.income.rows.map((x) => ['Income', x.code, x.name, x.amount]),
      ['Income', '', 'Total income', r.income.total],
      ...r.expenses.rows.map((x) => ['Expenses', x.code, x.name, x.amount]),
      ['Expenses', '', 'Total expenses', r.expenses.total],
      ['', '', 'Net profit', r.netProfit],
    ],
  }),

  'balance-sheet': (r) => ({
    title: `Balance Sheet ${r.asOf}`,
    columns: [text('Section', 12), text('Code', 8), text('Account', 26), money('Amount')],
    rows: [
      ...r.assets.rows.map((x) => ['Assets', x.code, x.name, x.amount]),
      ['Assets', '', 'Total assets', r.assets.total],
      ...r.liabilities.rows.map((x) => ['Liabilities', x.code, x.name, x.amount]),
      ['Liabilities', '', 'Total liabilities', r.liabilities.total],
      ...r.equity.rows.map((x) => ['Equity', x.code, x.name, x.amount]),
      ['Equity', '', 'Profit to date', r.equity.profitToDate],
      ['Equity', '', 'Total equity', r.equity.total],
    ],
  }),
};

// ?branch=all on TB / P&L / BS: one block per branch, then the combined block,
// with a Branch column in front.
function tableFor(name, report) {
  if (!report.combined) return TABLES[name](report);
  const blocks = [
    ...report.branches.map((b) => [b.branch.code, TABLES[name](b.report)]),
    ['All', TABLES[name](report.combined)],
  ];
  const first = blocks.at(-1)[1];
  return {
    title: `${first.title} all branches`,
    columns: [text('Branch', 8), ...first.columns],
    rows: blocks.flatMap(([code, t]) => t.rows.map((row) => [code, ...row])),
  };
}

const FORMATS = {
  csv: { type: 'text/csv; charset=utf-8', write: toCsv },
  xlsx: {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    write: toXlsx,
  },
};

export function sendExport(res, name, report, q) {
  const { type, write } = FORMATS[q.format];
  const period = [q.asOf ?? report.asOf ?? q.from, q.to].filter(Boolean).join('_');
  res
    .type(type)
    .attachment(`${name}-${period}${q.branch === 'all' ? '-all' : ''}.${q.format}`)
    .send(write(tableFor(name, report)));
}
