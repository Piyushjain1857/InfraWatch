import { useId } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState, LoadingSkeleton } from './FeedbackStates.jsx';

export function DataTable({
  caption,
  columns,
  rows,
  rowKey = (row) => row.id,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your filters or search criteria.',
  pagination = null,
  onPageChange = null,
  responsiveCards = true,
}) {
  const captionId = useId();

  if (loading) {
    return (
      <div className="iw-card">
        <LoadingSkeleton rows={6} height={42} />
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      <div tabIndex={0} role="region" aria-labelledby={captionId} className="iw-table-region">
        <table className={`iw-table ${responsiveCards ? 'iw-table--responsive' : ''}`}>
          <caption id={captionId}>{caption}</caption>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} scope="col" style={col.thStyle}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((col) => (
                  <td key={col.key} data-label={col.labelText || (typeof col.header === 'string' ? col.header : col.key)}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && onPageChange && (
        <div className="iw-pagination">
          <p className="iw-muted" style={{ fontSize: '0.84rem' }}>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total records)
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="iw-btn iw-btn--secondary iw-btn--sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              <span>Next</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
