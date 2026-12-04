import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  Mail,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  DepartmentHeadRecord,
  DepartmentType,
  NotificationLogRecord,
  PayloadType,
} from '../../types/operations';

const DEPT_OPTIONS: { value: DepartmentType; label: string }[] = [
  { value: 'ENERGY', label: 'Energy Manager' },
  { value: 'MAINTENANCE', label: 'Maintenance Manager' },
  { value: 'SECURITY', label: 'Security & Occupancy Manager' },
  { value: 'EXECUTIVE_COST', label: 'Executive & Cost Lead' },
];

const DEPT_LABEL_MAP: Record<string, string> = {
  ENERGY: 'Energy',
  MAINTENANCE: 'Maintenance',
  SECURITY: 'Security',
  OCCUPANCY: 'Occupancy',
  EXECUTIVE_COST: 'Executive & Cost',
};

const PAYLOAD_LABEL_MAP: Record<string, string> = {
  ALL: 'All Emails',
  ALERT: 'Alerts',
  REPORT: 'Reports',
  MAINTENANCE_TICKET: 'Repair Tickets',
};

export function DepartmentDirectoryModal() {
  const {
    activeMilestone,
    activeBuildingId,
    maintenanceBuildingId,
    occupancyBuildingId,
    costBuildingId,
    deptDirectoryOpen,
    deptDirectoryTab,
    openDeptDirectory,
    closeDeptDirectory,
    facilities,
    departmentHeads,
    notificationLogs,
    refreshOperationsData,
    smtpStatus,
    refreshSmtpStatus,
    requestEmailConfirmation,
    showToast,
  } = useEnergyDashboard();

  const isMaintenanceMode = activeMilestone === 'M2';
  const isSecurityMode = activeMilestone === 'M3';
  const isExecutiveMode = activeMilestone === 'M4';
  const activeDept: DepartmentType = isExecutiveMode
    ? 'EXECUTIVE_COST'
    : isSecurityMode
    ? 'SECURITY'
    : isMaintenanceMode
    ? 'MAINTENANCE'
    : 'ENERGY';

  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');
  const [payloadFilter, setPayloadFilter] = useState<'ALL' | PayloadType>('ALL');
  const [editingHead, setEditingHead] = useState<DepartmentHeadRecord | null>(null);
  const [showForm, setShowForm] = useState<boolean>(false);

  const [formFacilityId, setFormFacilityId] = useState<string>('FAC-001');
  const [formDept, setFormDept] = useState<DepartmentType>('ENERGY');
  const [formName, setFormName] = useState<string>('');
  const [formEmail, setFormEmail] = useState<string>('');
  const [formRole, setFormRole] = useState<string>('');
  const [formNotifyAlerts, setFormNotifyAlerts] = useState<boolean>(true);
  const [formAutoReports, setFormAutoReports] = useState<boolean>(true);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [testingHeadId, setTestingHeadId] = useState<number | null>(null);
  const [verifyingSmtp, setVerifyingSmtp] = useState<boolean>(false);
  const [smtpVerifyMessage, setSmtpVerifyMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [inspectedLog, setInspectedLog] = useState<NotificationLogRecord | null>(null);

  if (!deptDirectoryOpen) return null;

  const openAddForm = () => {
    setEditingHead(null);
    const scopedDefault = isExecutiveMode
      ? costBuildingId
      : isSecurityMode
      ? occupancyBuildingId
      : isMaintenanceMode
      ? maintenanceBuildingId
      : activeBuildingId;
    const defaultBuilding = scopedDefault !== 'ALL' ? scopedDefault : activeBuildingId;
    setFormFacilityId(defaultBuilding);
    setFormDept(activeDept);
    setFormName('');
    setFormEmail('');
    setFormRole('');
    setFormNotifyAlerts(true);
    setFormAutoReports(true);
    setShowForm(true);
  };

  const openEditForm = (head: DepartmentHeadRecord) => {
    setEditingHead(head);
    setFormFacilityId(head.facility_id);
    setFormDept(head.department_type);
    setFormName(head.head_name);
    setFormEmail(head.email_address);
    setFormRole(head.role_title);
    setFormNotifyAlerts(head.notify_on_critical_alerts);
    setFormAutoReports(head.auto_send_scheduled_reports);
    setShowForm(true);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editingHead
        ? `/api/department-heads/${editingHead.head_id}`
        : '/api/department-heads';
      const method = editingHead ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facility_id: formFacilityId,
          department_type: formDept,
          head_name: formName,
          email_address: formEmail,
          role_title: formRole,
          notify_on_critical_alerts: formNotifyAlerts,
          auto_send_scheduled_reports: formAutoReports,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save department head.');
      }
      await refreshOperationsData();
      setShowForm(false);
      setEditingHead(null);
      showToast(
        editingHead
          ? `Updated contact ${formName} (${formEmail})`
          : `Added ${formName} to ${formDept} routing directory`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleFlag = async (
    head: DepartmentHeadRecord,
    field: 'notify_on_critical_alerts' | 'auto_send_scheduled_reports'
  ) => {
    try {
      const res = await fetch(`/api/department-heads/${head.head_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: !head[field] }),
      });
      if (!res.ok) throw new Error('Failed to update toggle');
      await refreshOperationsData();
      showToast(`Updated routing preference for ${head.head_name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', true);
    }
  };

  const handleDelete = async (head: DepartmentHeadRecord) => {
    try {
      const res = await fetch(`/api/department-heads/${head.head_id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete contact');
      await refreshOperationsData();
      showToast(`Removed ${head.head_name} from directory`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', true);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    setSmtpVerifyMessage(null);
    try {
      const res = await fetch('/api/notifications/verify-smtp', { method: 'POST' });
      const data = (await res.json()) as {
        ok?: boolean;
        senderEmail?: string;
        host?: string;
        port?: number;
        error?: string;
      };
      await refreshSmtpStatus();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Gmail SMTP verification failed.');
      }
      const msg = `Connected to ${data.host}:${data.port} as ${data.senderEmail}`;
      setSmtpVerifyMessage({ ok: true, text: msg });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gmail SMTP verification failed.';
      setSmtpVerifyMessage({ ok: false, text: msg });
      showToast(msg, true);
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleSendTestEmail = async (head: DepartmentHeadRecord) => {
    setTestingHeadId(head.head_id);
    try {
      await requestEmailConfirmation({
        kind: 'TEST',
        facilityId: head.facility_id,
        departmentType: head.department_type,
        payloadType: 'ALERT',
        subject: `Test Email Check — ${head.department_type} Team`,
        summaryText: `This test confirms that real Gmail alerts, repair tickets, and reports from ${smtpStatus?.senderEmail || 'manuayinala312612@gmail.com'} are working for ${head.head_name} (${head.email_address}).`,
        severity: 'INFO',
        kpis: [
          { label: 'Building', value: formatBuildingName(head.facility_id, 'full') },
          { label: 'Team', value: head.department_type },
          { label: 'Alert Emails', value: head.notify_on_critical_alerts ? 'On' : 'Off' },
          { label: 'Report Emails', value: head.auto_send_scheduled_reports ? 'On' : 'Off' },
        ],
        testHeadId: head.head_id,
        defaultHeadIds: [head.head_id],
        toastPrefix: 'Test email',
      });
    } finally {
      setTestingHeadId(null);
    }
  };

  const scopedHeads = departmentHeads.filter((h) => h.department_type === activeDept);
  const scopedLogs = notificationLogs.filter((l) =>
    isExecutiveMode
      ? l.department_type === 'EXECUTIVE_COST'
      : isSecurityMode
      ? l.department_type === 'SECURITY' || l.department_type === 'OCCUPANCY'
      : isMaintenanceMode
      ? l.department_type === 'MAINTENANCE' || l.payload_type === 'MAINTENANCE_TICKET'
      : l.department_type === 'ENERGY' && l.payload_type !== 'MAINTENANCE_TICKET'
  );

  const filteredHeads =
    facilityFilter === 'ALL'
      ? scopedHeads
      : scopedHeads.filter((h) => h.facility_id === facilityFilter);

  const filteredLogs =
    payloadFilter === 'ALL'
      ? scopedLogs
      : scopedLogs.filter((l) => l.payload_type === payloadFilter);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-neutral-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Team Managers and Sent Emails"
    >
      <div className="fixed inset-0" onClick={closeDeptDirectory} />

      <aside className="relative z-10 w-full max-w-4xl bg-white dark:bg-[#141923] h-full border-l border-neutral-200 dark:border-neutral-800 shadow-elevated flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[#2B4C7E] dark:text-[#7BA6E0] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-semibold text-base text-neutral-900 dark:text-neutral-100">
                {isExecutiveMode
                  ? 'Executive & Cost Lead Emails'
                  : isSecurityMode
                  ? 'Security & Occupancy Emails'
                  : isMaintenanceMode
                  ? 'Maintenance Team Emails & Ticket History'
                  : 'Energy Manager Emails & History'}
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {isExecutiveMode
                  ? 'Choose who receives OPEX budget alerts, ROI briefings, and Unified Facility Intelligence reports'
                  : isSecurityMode
                  ? 'Choose who receives access control alerts and Occupancy & Security reports'
                  : isMaintenanceMode
                  ? 'Choose who receives predictive repair tickets, maintenance alerts, and health reports'
                  : 'Choose who gets energy alert emails and Energy & Power Reports'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeDeptDirectory}
            aria-label="Close team manager emails window"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 bg-neutral-50/70 dark:bg-neutral-900/40">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openDeptDirectory('directory')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                deptDirectoryTab === 'directory'
                  ? 'border-[#2B4C7E] text-[#2B4C7E] dark:text-[#7BA6E0]'
                  : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {isExecutiveMode
                ? 'Executive & Cost Leads'
                : isSecurityMode
                ? 'Security & Occupancy Leads'
                : isMaintenanceMode
                ? 'Maintenance Managers'
                : 'Energy Manager List'}{' '}
              ({scopedHeads.length})
            </button>
            <button
              type="button"
              onClick={() => openDeptDirectory('logs')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                deptDirectoryTab === 'logs'
                  ? 'border-[#2B4C7E] text-[#2B4C7E] dark:text-[#7BA6E0]'
                  : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Sent Emails History ({scopedLogs.length})
            </button>
          </div>

          {deptDirectoryTab === 'directory' && (
            <button
              type="button"
              onClick={openAddForm}
              className="mb-1.5 inline-flex items-center gap-1.5 bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isExecutiveMode
                  ? 'Add Executive Contact'
                  : isSecurityMode
                  ? 'Add Security Contact'
                  : isMaintenanceMode
                  ? 'Add Maintenance Manager'
                  : 'Add Energy Manager'}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Gmail SMTP Sender Status Strip */}
          <div
            className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              smtpStatus?.configured
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20'
                : 'border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20'
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
                {smtpStatus?.configured ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span>
                  Gmail Sender:{' '}
                  <span className="font-mono">
                    {smtpStatus?.senderEmail || 'manuayinala312612@gmail.com'}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                {smtpStatus?.configured
                  ? `Live SMTP configured (${smtpStatus.host}:${smtpStatus.port}). All selected Manager Mails contacts receive real emails.`
                  : 'Add GMAIL_APP_PASSWORD (or SMTP_PASS) for manuayinala312612@gmail.com in AI Studio Secrets to send real emails.'}
              </p>
              {smtpVerifyMessage && (
                <p
                  className={`text-[11px] font-medium ${
                    smtpVerifyMessage.ok
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {smtpVerifyMessage.text}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={verifyingSmtp}
              onClick={() => void handleVerifySmtp()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {verifyingSmtp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              )}
              <span>{verifyingSmtp ? 'Testing...' : 'Verify Gmail Connection'}</span>
            </button>
          </div>

          {deptDirectoryTab === 'directory' ? (
            <>
              {/* Add / Edit Form */}
              {showForm && (
                <form
                  onSubmit={(e) => void handleSaveForm(e)}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      {editingHead ? `Edit Manager: ${editingHead.head_name}` : 'Add New Manager'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        Building
                      </label>
                      <select
                        value={formFacilityId}
                        onChange={(e) => setFormFacilityId(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        {facilities.map((f) => (
                          <option key={f.facility_id} value={f.facility_id}>
                            {formatBuildingName(f.facility_id, 'full')}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        Team / Department
                      </label>
                      <select
                        value={formDept}
                        onChange={(e) => setFormDept(e.target.value as DepartmentType)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        {DEPT_OPTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        Job Title
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Energy Manager"
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Elena Rostova"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@facilityops.io"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer text-neutral-900 dark:text-neutral-200">
                        <input
                          type="checkbox"
                          checked={formNotifyAlerts}
                          onChange={(e) => setFormNotifyAlerts(e.target.checked)}
                        />
                        <span>Send Urgent Alert Emails</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-neutral-900 dark:text-neutral-200">
                        <input
                          type="checkbox"
                          checked={formAutoReports}
                          onChange={(e) => setFormAutoReports(e.target.checked)}
                        />
                        <span>Send Scheduled Reports</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {submitting ? 'Saving...' : editingHead ? 'Save Changes' : 'Add Manager'}
                    </button>
                  </div>
                </form>
              )}

              {/* Filter Bar */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  {['ALL', ...facilities.map((f) => f.facility_id)].map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setFacilityFilter(fid)}
                      className={
                        facilityFilter === fid
                          ? 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 cursor-pointer'
                          : 'px-2.5 py-1 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer'
                      }
                    >
                      {formatBuildingName(fid)}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  Showing {filteredHeads.length} managers
                </span>
              </div>

              {/* CRUD Table */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                      <th className="py-2.5 px-3 font-semibold">Manager &amp; Role</th>
                      <th className="py-2.5 px-3 font-semibold">Building &amp; Team</th>
                      <th className="py-2.5 px-3 font-semibold">Email Address</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Alerts</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Reports</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {filteredHeads.map((head) => (
                      <tr
                        key={head.head_id}
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                      >
                        <td className="py-3 px-3">
                          <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                            {head.head_name}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {head.role_title}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                            {DEPT_LABEL_MAP[head.department_type] || head.department_type}
                          </div>
                          <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                            {formatBuildingName(head.facility_id, 'full')}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-neutral-700 dark:text-neutral-200">
                          {head.email_address}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => void handleToggleFlag(head, 'notify_on_critical_alerts')}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                              head.notify_on_critical_alerts
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                                : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500'
                            }`}
                          >
                            {head.notify_on_critical_alerts ? 'ON' : 'OFF'}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleFlag(head, 'auto_send_scheduled_reports')
                            }
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                              head.auto_send_scheduled_reports
                                ? 'bg-[#2B4C7E]/10 border-[#2B4C7E]/30 text-[#2B4C7E] dark:text-[#7BA6E0]'
                                : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-500'
                            }`}
                          >
                            {head.auto_send_scheduled_reports ? 'ON' : 'OFF'}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={testingHeadId === head.head_id}
                              onClick={() => void handleSendTestEmail(head)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer"
                            >
                              <Send className="w-3 h-3 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                              <span>
                                {testingHeadId === head.head_id ? 'Sending...' : 'Send Test Email'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(head)}
                              title="Edit"
                              className="p-1.5 rounded-md text-neutral-500 hover:text-[#2B4C7E] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(head)}
                              title="Remove"
                              className="p-1.5 rounded-md text-neutral-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  {(isMaintenanceMode
                    ? (['ALL', 'MAINTENANCE_TICKET', 'REPORT', 'ALERT'] as const)
                    : (['ALL', 'ALERT', 'REPORT'] as const)
                  ).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setPayloadFilter(pt)}
                      className={
                        payloadFilter === pt
                          ? 'px-2.5 py-1 rounded-md text-xs font-semibold bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 cursor-pointer'
                          : 'px-2.5 py-1 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer'
                      }
                    >
                      {PAYLOAD_LABEL_MAP[pt] || pt}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  Showing {filteredLogs.length} emails
                </span>
              </div>

              {/* Delivery Audit Table */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                      <th className="py-2.5 px-3 font-semibold">Time Sent</th>
                      <th className="py-2.5 px-3 font-semibold">Sent To</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 font-semibold">Subject &amp; File</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {filteredLogs.map((log) => (
                      <tr
                        key={log.log_id}
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                          {log.sent_at.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                            {log.recipient_name} · {DEPT_LABEL_MAP[log.department_type] || log.department_type}
                          </div>
                          <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                            {log.recipient_email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-200">
                            {PAYLOAD_LABEL_MAP[log.payload_type] || log.payload_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                            {log.subject}
                          </div>
                          {log.attachment_name && (
                            <div className="font-mono text-[10px] text-[#2B4C7E] dark:text-[#7BA6E0]">
                              File: {log.attachment_name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                              log.status === 'SENT'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {log.status === 'SENT' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            {log.status === 'SENT' ? 'Sent' : 'Failed'} ·{' '}
                            {log.delivery_mode === 'SANDBOX' ? 'Test Mode' : 'Gmail SMTP'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setInspectedLog(log)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View Email</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Rendered HTML Email Inspector */}
              {inspectedLog && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#0D1117] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                      <span>
                        Email Preview — {inspectedLog.subject} (
                        {inspectedLog.delivery_mode === 'SANDBOX' ? 'Test Mode' : 'Gmail SMTP'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedLog(null)}
                      className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                    >
                      Close Preview
                    </button>
                  </div>
                  <iframe
                    title="Email Preview"
                    srcDoc={inspectedLog.rendered_html}
                    className="w-full h-72 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
