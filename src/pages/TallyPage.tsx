import { Download, RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import {
  DataTable,
  inputClass,
  labelClass,
  Modal,
  PageHeader,
  primaryBtnClass,
  secondaryBtnClass,
  StatCard,
  StatusText,
} from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../lib/calculations';
import { saveTallyConfig, updateTallyJobStatus } from '../lib/erpService';
import { buildTallyVoucherXml, downloadTextFile } from '../lib/exporters';
import type { TallySyncJob } from '../types/erp';

export function TallyPage() {
  const { profile } = useAuth();
  const { tallyConfig, tallyJobs, products, refreshAll } = useErpData();
  const { notify } = useToast();

  const [tab, setTab] = useState<'queue' | 'mapping' | 'reconcile'>('queue');
  const [cfg, setCfg] = useState(tallyConfig);
  const [savingCfg, setSavingCfg] = useState(false);
  const [xmlModal, setXmlModal] = useState<{ job: TallySyncJob; xml: string } | null>(null);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingCfg(true);
    try {
      await saveTallyConfig({ ...cfg, updatedBy: profile.uid }, profile);
      await refreshAll();
      notify('Tally mapping saved', 'success');
    } catch (err) {
      notify('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleExportXml = async (job: TallySyncJob) => {
    const xml = buildTallyVoucherXml(job, tallyConfig);
    setXmlModal({ job, xml });
  };

  const handleRetry = async (job: TallySyncJob) => {
    if (!profile) return;
    await updateTallyJobStatus(job, 'pending', profile, '');
    await refreshAll();
    notify('Job requeued', 'info', `${job.docNumber} is queued for the local Tally.ERP 9 agent.`);
  };

  const handleMarkExported = async (job: TallySyncJob) => {
    if (!profile) return;
    const xml = buildTallyVoucherXml(job, tallyConfig);
    downloadTextFile(`${job.docNumber}_${job.voucherType}.xml`, xml);
    await updateTallyJobStatus(job, 'exported', profile);
    await refreshAll();
    notify('Tally XML downloaded', 'success', 'Import this XML in your local Tally.ERP 9 installation.');
  };

  const pendingCount = tallyJobs.filter((j) => j.status === 'pending' || j.status === 'exported').length;
  const syncedCount = tallyJobs.filter((j) => j.status === 'synced').length;
  const failedCount = tallyJobs.filter((j) => j.status === 'failed').length;

  return (
    <div>
      <PageHeader
        title="Tally.ERP 9 Integration"
        description="Local integration agent adapter, ledger/GST/voucher mappings, XML export queue, and reconciliation."
      />

      {/* Honest integration disclosure banner */}
      <div className="mb-6 rounded-[12px] border border-[#F59E0B]/35 bg-[#F59E0B]/6 p-4 flex items-start gap-3 text-[13px] text-[#78350F]">
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]" />
        <div>
          <p className="font-semibold text-[#111827]">Local Integration Agent Required (Not Connected Over Public Internet)</p>
          <p className="mt-0.5 text-[#475569]">
            For security, Tally.ERP 9&apos;s local XML/HTTP port is never exposed directly to the cloud. Install the
            branch local agent on the Windows PC running Tally.ERP 9, or download approved voucher XML files below for
            verified manual import.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard label="Local Agent Status" value="Standby" meta="Awaiting branch agent handshake" />
        <StatCard label="Pending / Exported" value={String(pendingCount)} tone="warning" meta="Ready for Tally import" />
        <StatCard label="Synced Vouchers" value={String(syncedCount)} tone="success" meta="Confirmed in Tally" />
        <StatCard label="Failed Jobs" value={String(failedCount)} tone={failedCount > 0 ? 'danger' : 'default'} meta="Available for retry" />
      </div>

      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5EAF1] rounded-[10px] mb-5">
        {([
          ['queue', 'Sync Queue & History'],
          ['mapping', 'Ledger & Voucher Mapping'],
          ['reconcile', 'Reconciliation Report'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-[12.5px] font-medium rounded-[7px] ${tab === key ? 'bg-[#172554] text-white' : 'text-[#64748B]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'queue' && (
        <DataTable
          rows={tallyJobs}
          searchPlaceholder="Search document #, voucher type, or party..."
          searchFilter={(j, q) =>
            j.docNumber.toLowerCase().includes(q) ||
            j.partyName.toLowerCase().includes(q) ||
            j.voucherType.toLowerCase().includes(q)
          }
          emptyTitle="No Tally sync jobs queued"
          emptyDescription="Approving a Sales Bill, Purchase Bill, or Money Receipt automatically queues a voucher job. Delivery Challans are excluded."
          columns={[
            { key: 'doc', label: 'Document #', render: (j) => <span className="font-mono font-medium text-[#172554]">{j.docNumber}</span> },
            { key: 'vch', label: 'Voucher Type', render: (j) => <span>{j.voucherType} Voucher</span> },
            { key: 'party', label: 'Party Ledger', render: (j) => <span className="font-medium">{j.partyName}</span> },
            { key: 'amount', label: 'Amount', align: 'right', render: (j) => <span className="font-mono tabular-nums font-semibold">{formatCurrency(j.amount)}</span> },
            { key: 'status', label: 'Status', render: (j) => <StatusText status={j.status} /> },
            { key: 'attempts', label: 'Attempts', align: 'right', render: (j) => <span className="font-mono tabular-nums">{j.attempts}</span> },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (j) => (
                <div className="inline-flex items-center gap-2.5">
                  <button type="button" onClick={() => handleExportXml(j)} className="text-[12.5px] font-medium text-[#2563EB] hover:underline">
                    Preview XML
                  </button>
                  <button type="button" onClick={() => handleMarkExported(j)} className="text-[12.5px] text-[#475569] hover:text-[#111827] inline-flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> XML
                  </button>
                  {j.status === 'failed' && (
                    <button type="button" onClick={() => handleRetry(j)} className="text-[12.5px] font-medium text-[#D97706] hover:underline inline-flex items-center gap-1">
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'mapping' && (
        <form onSubmit={handleSaveConfig} className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Tally Company Name</label>
              <input className={inputClass} value={cfg.tallyCompanyName} onChange={(e) => setCfg({ ...cfg, tallyCompanyName: e.target.value })} />
            </div>
            <div>
              <label className={labelClass}>Local Agent Endpoint Label</label>
              <input className={`${inputClass} font-mono`} value={cfg.agentEndpointLabel} onChange={(e) => setCfg({ ...cfg, agentEndpointLabel: e.target.value })} />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5EAF1]">
            <h3 className="text-[14px] font-semibold text-[#111827] mb-3">Voucher Mapping Policy</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
              <div className="rounded-[9px] border border-[#E5EAF1] p-3"><p className="text-[#64748B] text-[12px]">Approved Sales Bill</p><p className="font-semibold text-[#172554] mt-0.5">→ Sales Voucher</p></div>
              <div className="rounded-[9px] border border-[#E5EAF1] p-3"><p className="text-[#64748B] text-[12px]">Approved Purchase Bill</p><p className="font-semibold text-[#172554] mt-0.5">→ Purchase Voucher</p></div>
              <div className="rounded-[9px] border border-[#E5EAF1] p-3"><p className="text-[#64748B] text-[12px]">Approved Money Receipt</p><p className="font-semibold text-[#172554] mt-0.5">→ Receipt Voucher</p></div>
              <div className="rounded-[9px] border border-[#E5EAF1] p-3"><p className="text-[#64748B] text-[12px]">Delivery Challan</p><p className="font-semibold text-[#64748B] mt-0.5">Operational Only (Excluded)</p></div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5EAF1] grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div><label className={labelClass}>Sales Ledger</label><input className={inputClass} value={cfg.ledgerMappings.salesLedger} onChange={(e) => setCfg({ ...cfg, ledgerMappings: { ...cfg.ledgerMappings, salesLedger: e.target.value } })} /></div>
            <div><label className={labelClass}>Purchase Ledger</label><input className={inputClass} value={cfg.ledgerMappings.purchaseLedger} onChange={(e) => setCfg({ ...cfg, ledgerMappings: { ...cfg.ledgerMappings, purchaseLedger: e.target.value } })} /></div>
            <div><label className={labelClass}>Bank Ledger</label><input className={inputClass} value={cfg.ledgerMappings.bankLedger} onChange={(e) => setCfg({ ...cfg, ledgerMappings: { ...cfg.ledgerMappings, bankLedger: e.target.value } })} /></div>
            <div><label className={labelClass}>Output CGST Ledger</label><input className={inputClass} value={cfg.gstLedgerMappings.cgstOutput} onChange={(e) => setCfg({ ...cfg, gstLedgerMappings: { ...cfg.gstLedgerMappings, cgstOutput: e.target.value } })} /></div>
            <div><label className={labelClass}>Output SGST Ledger</label><input className={inputClass} value={cfg.gstLedgerMappings.sgstOutput} onChange={(e) => setCfg({ ...cfg, gstLedgerMappings: { ...cfg.gstLedgerMappings, sgstOutput: e.target.value } })} /></div>
            <div><label className={labelClass}>Output IGST Ledger</label><input className={inputClass} value={cfg.gstLedgerMappings.igstOutput} onChange={(e) => setCfg({ ...cfg, gstLedgerMappings: { ...cfg.gstLedgerMappings, igstOutput: e.target.value } })} /></div>
          </div>

          <div className="pt-4 border-t border-[#E5EAF1]">
            <h3 className="text-[14px] font-semibold text-[#111827] mb-2">Stock Item Mapping Preview ({products.length} SKUs)</h3>
            <p className="text-[12.5px] text-[#64748B]">By default, ERP product names map 1:1 to Tally stock items during XML generation.</p>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={savingCfg} className={primaryBtnClass}>
              <Save className="w-4 h-4" /> {savingCfg ? 'Saving...' : 'Save Tally Configuration'}
            </button>
          </div>
        </form>
      )}

      {tab === 'reconcile' && (
        <div className="rounded-[12px] border border-[#E5EAF1] bg-white p-6 space-y-4">
          <h3 className="text-[15px] font-semibold text-[#111827]">ERP vs Tally Voucher Reconciliation</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
            {(['Sales', 'Purchase', 'Receipt'] as const).map((vt) => {
              const subset = tallyJobs.filter((j) => j.voucherType === vt);
              const total = subset.reduce((a, b) => a + b.amount, 0);
              const synced = subset.filter((j) => j.status === 'synced').reduce((a, b) => a + b.amount, 0);
              return (
                <div key={vt} className="rounded-[10px] border border-[#E5EAF1] p-4 space-y-1.5">
                  <p className="font-semibold text-[#172554]">{vt} Vouchers</p>
                  <div className="flex justify-between"><span className="text-[#64748B]">Queued Total</span><span className="font-mono tabular-nums">{formatCurrency(total)}</span></div>
                  <div className="flex justify-between"><span className="text-[#64748B]">Confirmed Synced</span><span className="font-mono tabular-nums text-[#16A34A]">{formatCurrency(synced)}</span></div>
                  <div className="flex justify-between pt-1.5 border-t border-[#E5EAF1]"><span className="text-[#64748B]">Difference</span><span className="font-mono tabular-nums text-[#D97706]">{formatCurrency(total - synced)}</span></div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(xmlModal)}
        onClose={() => setXmlModal(null)}
        title={xmlModal ? `Tally.ERP 9 XML · ${xmlModal.job.docNumber}` : ''}
        subtitle="Compatible XML voucher envelope ready for local Tally.ERP 9 import."
        maxWidth="max-w-3xl"
        footer={
          xmlModal && (
            <button type="button" onClick={() => downloadTextFile(`${xmlModal.job.docNumber}.xml`, xmlModal.xml)} className={primaryBtnClass}>
              <Download className="w-4 h-4" /> Download XML File
            </button>
          )
        }
      >
        {xmlModal && (
          <pre className="p-4 rounded-[10px] bg-[#0F172A] text-[#E2E8F0] text-[12px] font-mono overflow-x-auto leading-relaxed">
            {xmlModal.xml}
          </pre>
        )}
      </Modal>
    </div>
  );
}
