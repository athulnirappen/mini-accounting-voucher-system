import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../lib/api.js';
import { downloadReport } from '../../lib/download.js';
import { toast } from '../../lib/toast.js';
import { reportParams, reportQuery } from '../../lib/reportParams.js';
import { todayIso } from '../../lib/voucherForm.js';

// One report screen's state: filters from the URL, the query, and CSV / XLSX export.
export function useReport(name) {
  const [search, setSearch] = useSearchParams();
  const params = reportParams(search, todayIso());
  const query = reportQuery(name, params);

  const result = useQuery({
    queryKey: ['reports', name, query],
    queryFn: ({ signal }) => api(`/reports/${name}`, { query, signal }),
    enabled: query !== null,
    placeholderData: keepPreviousData,
    retry: false,
  });

  // A changed filter starts at page 1; only a page change keeps the page
  const set = (changes) => {
    const next = new URLSearchParams(search);
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v === null || v === undefined) next.delete(k);
      else next.set(k, String(v));
    }
    if (!('page' in changes)) next.delete('page');
    setSearch(next, { replace: true });
  };

  const [exporting, setExporting] = useState(null);
  const exportAs = async (format) => {
    if (!query || exporting) return;
    setExporting(format);
    try {
      // The export always holds every row, whatever page is on screen
      const { page: _page, limit: _limit, ...rest } = query;
      const file = await downloadReport(
        `/reports/${name}`,
        { ...rest, format },
        `${name}.${format}`,
      );
      toast.success(`Downloaded ${file}`);
    } catch (err) {
      toast.error(err);
    } finally {
      setExporting(null);
    }
  };

  return { params, query, result, set, exportAs, exporting };
}
