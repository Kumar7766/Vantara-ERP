import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Inbox, Search, X, XCircle } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import type { DocumentStatus } from '../../types/erp';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-[#111827] leading-tight">{title}</h1>
        {description && <p className="text-[13.5px] text-[#64748B] mt-1">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  meta,
  tone = 'default',
  onClick,
}: {
  label: string;
  value: string;
  meta?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'accent';
  onClick?: () => void;
}) {
  const valueTone =
    tone === 'success'
      ? 'text-[#16A34A]'
      : tone === 'warning'
        ? 'text-[#D97706]'
        : tone === 'danger'
          ? 'text-[#DC2626]'
          : tone === 'accent'
            ? 'text-[#2563EB]'
            : 'text-[#111827]';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left w-full rounded-[12px] border border-[#E5EAF1] bg-white p-5 transition-all duration-150 ${
        onClick ? 'hover:border-[#2563EB]/40 hover:shadow-sm cursor-pointer' : ''
      }`}
    >
      <p className="text-[12.5px] font-medium text-[#64748B]">{label}</p>
      <p className={`text-[22px] font-semibold tracking-tight mt-2 tabular-nums font-mono ${valueTone}`}>{value}</p>
      {meta && <p className="text-[12px] text-[#64748B] mt-1.5">{meta}</p>}
    </Tag>
  );
}

// Zero-pill semantic status indicator with icon + explicit text label
export function StatusText({ status }: { status: DocumentStatus | string }) {
  const normalized = status.toLowerCase();
  if (normalized === 'approved' || normalized === 'synced' || normalized === 'active' || normalized === 'delivered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#16A34A] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{normalized.replace(/_/g, ' ')}</span>
      </span>
    );
  }
  if (normalized === 'pending_approval' || normalized === 'pending' || normalized === 'dispatched' || normalized === 'exported') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#D97706] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{normalized.replace(/_/g, ' ')}</span>
      </span>
    );
  }
  if (normalized === 'rejected' || normalized === 'failed' || normalized === 'cancelled' || normalized === 'conflict' || normalized === 'inactive') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#DC2626] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{normalized.replace(/_/g, ' ')}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#64748B] whitespace-nowrap">
      <span className="capitalize">{normalized.replace(/_/g, ' ')}</span>
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-2xl',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172554]/30 backdrop-blur-[2px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-[14px] border border-[#E5EAF1] bg-white shadow-xl overflow-hidden`}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E5EAF1] shrink-0">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">{title}</h2>
                {subtitle && <p className="text-[12.5px] text-[#64748B] mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#111827] hover:bg-[#F6F8FC] transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && (
              <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E5EAF1] bg-[#F6F8FC]/60 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-[12px] border border-dashed border-[#CBD5E1] bg-white">
      <div className="w-11 h-11 rounded-[10px] bg-[#F6F8FC] border border-[#E5EAF1] flex items-center justify-center text-[#64748B] mb-3.5">
        <Inbox className="w-5 h-5" />
      </div>
      <h3 className="text-[15px] font-semibold text-[#111827]">{title}</h3>
      <p className="text-[13px] text-[#64748B] mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
      <div className="h-11 bg-[#F6F8FC] border-b border-[#E5EAF1]" />
      <div className="divide-y divide-[#E5EAF1]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 px-5 flex items-center gap-4 animate-pulse">
            <div className="h-3.5 w-24 rounded bg-[#E5EAF1]" />
            <div className="h-3.5 w-44 rounded bg-[#E5EAF1]" />
            <div className="h-3.5 w-28 rounded bg-[#E5EAF1] ml-auto" />
            <div className="h-3.5 w-20 rounded bg-[#E5EAF1]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#DC2626]/25 bg-[#DC2626]/5 px-4 py-3 text-[13px] text-[#991B1B] mb-5">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="text-[12.5px] font-semibold text-[#991B1B] underline whitespace-nowrap"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export interface DataTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  searchPlaceholder = 'Search records...',
  searchFilter,
  toolbarExtra,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or create a new entry.',
  emptyAction,
  pageSize = 10,
  onRowClick,
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  searchPlaceholder?: string;
  searchFilter?: (row: T, term: string) => boolean;
  toolbarExtra?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  pageSize?: number;
  onRowClick?: (row: T) => void;
}) {
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q || !searchFilter) return rows;
    return rows.filter((r) => searchFilter(r, q));
  }, [rows, term, searchFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="rounded-[12px] border border-[#E5EAF1] bg-white overflow-hidden">
      {(searchFilter || toolbarExtra) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-b border-[#E5EAF1]">
          {searchFilter ? (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="w-full h-9 pl-9 pr-3 text-[13px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px] text-[#111827] placeholder:text-[#64748B] focus:bg-white focus:border-[#2563EB] focus:outline-none transition-colors"
              />
            </div>
          ) : (
            <div />
          )}
          {toolbarExtra && <div className="flex items-center gap-2 flex-wrap">{toolbarExtra}</div>}
        </div>
      )}

      {pageRows.length === 0 ? (
        <div className="py-12 px-6 text-center">
          <p className="text-[14px] font-semibold text-[#111827]">{emptyTitle}</p>
          <p className="text-[12.5px] text-[#64748B] mt-1">{emptyDescription}</p>
          {emptyAction && <div className="mt-4">{emptyAction}</div>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#F6F8FC] border-b border-[#E5EAF1]">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-2.5 text-[12px] font-semibold text-[#64748B] whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF1]">
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors ${onRowClick ? 'hover:bg-[#F6F8FC] cursor-pointer' : 'hover:bg-[#F6F8FC]/60'}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-[13px] text-[#111827] align-middle ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#E5EAF1] bg-[#F6F8FC]/50 text-[12px] text-[#64748B]">
          <span className="tabular-nums">
            Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of{' '}
            {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-[6px] border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F6F8FC]"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 tabular-nums font-medium text-[#111827]">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-[6px] border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-[#F6F8FC]"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export const inputClass =
  'w-full h-9 px-3 text-[13px] bg-white border border-[#E5EAF1] rounded-[8px] text-[#111827] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none transition-colors';
export const labelClass = 'block text-[12px] font-medium text-[#374151] mb-1.5';
export const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-medium text-white bg-[#172554] hover:bg-[#1e3168] rounded-[9px] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50';
export const royalBtnClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-[9px] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50';
export const secondaryBtnClass =
  'inline-flex items-center justify-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#111827] bg-white border border-[#E5EAF1] hover:bg-[#F6F8FC] rounded-[9px] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50';
