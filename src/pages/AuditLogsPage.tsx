import { Download } from 'lucide-react';
import { useState } from 'react';
import { DataTable, PageHeader, secondaryBtnClass } from '../components/ui/Primitives';
import { useErpData } from '../context/ErpDataContext';
import { timestampToDateString } from '../lib/calculations';
import { exportRowsToCsv } from '../lib/exporters';

export function AuditLogsPage() {
  const { auditLogs } = useErpData();
  const [moduleFilter, setModuleFilter] = useState('all');

  const modules = Array.from(new Set(auditLogs.map((l) => l.module))).sort();
  const filtered = moduleFilter === 'all' ? auditLogs : auditLogs.filter((l) => l.module === moduleFilter);

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Immutable append-only activity log recording financial posts, approvals, master edits, and settings updates."
        actions={
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'audit-logs',
                ['Timestamp', 'Module', 'Action', 'Entity #', 'Actor', 'Role', 'Summary'],
                filtered.map((l) => [
                  timestampToDateString(l.createdAt), l.module, l.action, l.entityNumber || l.entityId, l.actorName, l.actorRole, l.summary,
                ]),
              )
            }
            className={secondaryBtnClass}
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        }
      />

      <DataTable
        rows={filtered}
        searchPlaceholder="Search summary, actor, action, or document #..."
        searchFilter={(l, q) =>
          l.summary.toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          (l.entityNumber || '').toLowerCase().includes(q)
        }
        toolbarExtra={
          <select
            className="h-9 px-2.5 text-[12.5px] bg-[#F6F8FC] border border-[#E5EAF1] rounded-[8px]"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <option value="all">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        }
        emptyTitle="No audit events logged yet"
        emptyDescription="Every transaction submission, approval, rejection, and configuration change is logged permanently."
        columns={[
          { key: 'time', label: 'Timestamp', render: (l) => <span className="font-mono text-[12px] text-[#64748B] whitespace-nowrap">{timestampToDateString(l.createdAt)}</span> },
          { key: 'module', label: 'Module', render: (l) => <span className="font-medium text-[#172554]">{l.module}</span> },
          { key: 'action', label: 'Action', render: (l) => <span className="font-mono text-[12px] text-[#475569]">{l.action}</span> },
          { key: 'actor', label: 'Actor', render: (l) => <div><p className="text-[12.5px] font-medium">{l.actorName}</p><p className="text-[11px] text-[#64748B]">{l.actorRole.replace('_', ' ')}</p></div> },
          { key: 'summary', label: 'Summary', render: (l) => <span className="text-[#475569]">{l.summary}</span> },
        ]}
      />
    </div>
  );
}
