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
import type {
  DepartmentHeadRecord,
  DepartmentType,
  NotificationLogRecord,
  PayloadType,
} from '../../types/operations';

const DEPT_OPTIONS: { value: DepartmentType; label: string }[] = [
  { value: 'ENERGY', label: 'Energy Manager' },
  { value: 'MAINTENANCE', label: 'Maintenance Manager' },
];

const DEPT_LABEL_MAP: Record<string, string> = {
  ENERGY: 'Energy',
  MAINTENANCE: 'Maintenance',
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
  const activeDept: DepartmentType = isMaintenanceMode ? 'MAINTENANCE' : 'ENERGY';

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
    const defaultBuilding =
      isMaintenanceMode && maintenanceBuildingId !== 'ALL'
        ? maintenanceBuildingId
        : activeBuildingId;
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
          { label: 'Building', value: head.facility_id },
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
    isMaintenanceMode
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
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 dark:bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Team Managers and Sent Emails"
    >
      <div className="fixed inset-0" onClick={closeDeptDirectory} />

      <aside className="relative z-10 w-full max-w-4xl bg-white dark:bg-nocCard h-full border-l border-slate-200 dark:border-nocBorder shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-nocBorder flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                {isMaintenanceMode
                  ? 'Maintenance Team Emails & Ticket History'
                  : 'Energy Manager Emails & History'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isMaintenanceMode
                  ? 'Choose who receives predictive repair tickets, maintenance alerts, and health reports'
                  : 'Choose who gets energy alert emails and Energy & Power Reports'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeDeptDirectory}
            aria-label="Close team manager emails window"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-nocBorder flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-nocCardElevated/40">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openDeptDirectory('directory')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                deptDirectoryTab === 'directory'
                  ? 'border-royalBlue text-royalBlue dark:text-blue-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
              }`}
            >
              {isMaintenanceMode ? 'Maintenance Managers' : 'Energy Manager List'} (
              {scopedHeads.length})
            </button>
            <button
              type="button"
              onClick={() => openDeptDirectory('logs')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                deptDirectoryTab === 'logs'
                  ? 'border-royalBlue text-royalBlue dark:text-blue-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
              }`}
            >
              Sent Emails History ({scopedLogs.length})
            </button>
          </div>

          {deptDirectoryTab === 'directory' && (
            <button
              type="button"
              onClick={openAddForm}
              className="mb-1.5 inline-flex items-center gap-1.5 bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isMaintenanceMode ? 'Add Maintenance Manager' : 'Add Energy Manager'}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Gmail SMTP Sender Status Strip */}
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              smtpStatus?.configured
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/25'
                : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/25'
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-slateDark dark:text-white">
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
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slateDark dark:text-white cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {verifyingSmtp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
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
                  className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/25 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slateDark dark:text-white">
                      {editingHead ? `Edit Manager: ${editingHead.head_name}` : 'Add New Manager'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="text-xs text-slate-500 hover:text-slateDark dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Building
                      </label>
                      <select
                        value={formFacilityId}
                        onChange={(e) => setFormFacilityId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      >
                        {facilities.map((f) => (
                          <option key={f.facility_id} value={f.facility_id}>
                            {f.facility_id} · {f.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Team / Department
                      </label>
                      <select
                        value={formDept}
                        onChange={(e) => setFormDept(e.target.value as DepartmentType)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      >
                        {DEPT_OPTIONS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Job Title
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Energy Manager"
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Elena Rostova"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@facilityops.io"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer text-slateDark dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={formNotifyAlerts}
                          onChange={(e) => setFormNotifyAlerts(e.target.checked)}
                        />
                        <span>Send Urgent Alert Emails</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-slateDark dark:text-slate-200">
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
                      className="bg-royalBlue hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? 'Saving...' : editingHead ? 'Save Changes' : 'Add Manager'}
                    </button>
                  </div>
                </form>
              )}

              {/* Filter Bar */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {['ALL', ...facilities.map((f) => f.facility_id)].map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setFacilityFilter(fid)}
                      className={
                        facilityFilter === fid
                          ? 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-slateDark dark:bg-royalBlue text-white cursor-pointer'
                          : 'px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 cursor-pointer'
                      }
                    >
                      {fid === 'ALL' ? 'All Buildings' : fid}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Showing {filteredHeads.length} managers
                </span>
              </div>

              {/* CRUD Table */}
              <div className="rounded-xl border border-slate-200 dark:border-nocBorder overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-nocCardElevated border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 font-semibold">Manager &amp; Role</th>
                      <th className="py-2.5 px-3 font-semibold">Building &amp; Team</th>
                      <th className="py-2.5 px-3 font-semibold">Email Address</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Alerts</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Reports</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredHeads.map((head) => (
                      <tr
                        key={head.head_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-nocCardElevated/40"
                      >
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slateDark dark:text-white">
                            {head.head_name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {head.role_title}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono text-[11px] font-bold text-royalBlue dark:text-blue-400">
                            {DEPT_LABEL_MAP[head.department_type] || head.department_type}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {head.facility_id}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                          {head.email_address}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => void handleToggleFlag(head, 'notify_on_critical_alerts')}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                              head.notify_on_critical_alerts
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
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
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                              head.auto_send_scheduled_reports
                                ? 'bg-blue-100 dark:bg-blue-950 text-royalBlue dark:text-blue-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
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
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slateDark dark:text-white cursor-pointer"
                            >
                              <Send className="w-3 h-3 text-royalBlue dark:text-blue-400" />
                              <span>
                                {testingHeadId === head.head_id ? 'Sending...' : 'Send Test Email'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(head)}
                              title="Edit"
                              className="p-1.5 rounded-md text-slate-500 hover:text-royalBlue hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(head)}
                              title="Remove"
                              className="p-1.5 rounded-md text-slate-500 hover:text-roseRed hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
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
                <div className="flex items-center gap-1.5">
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
                          ? 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-royalBlue text-white cursor-pointer'
                          : 'px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 cursor-pointer'
                      }
                    >
                      {PAYLOAD_LABEL_MAP[pt] || pt}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Showing {filteredLogs.length} emails
                </span>
              </div>

              {/* Delivery Audit Table */}
              <div className="rounded-xl border border-slate-200 dark:border-nocBorder overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-nocCardElevated border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 font-semibold">Time Sent</th>
                      <th className="py-2.5 px-3 font-semibold">Sent To</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 font-semibold">Subject &amp; File</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.map((log) => (
                      <tr
                        key={log.log_id}
                        className="hover:bg-slate-50/70 dark:hover:bg-nocCardElevated/40"
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {log.sent_at.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slateDark dark:text-white">
                            {log.recipient_name} · {DEPT_LABEL_MAP[log.department_type] || log.department_type}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {log.recipient_email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-nocCardElevated text-slateDark dark:text-slate-200">
                            {PAYLOAD_LABEL_MAP[log.payload_type] || log.payload_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="font-medium text-slateDark dark:text-slate-100 truncate">
                            {log.subject}
                          </div>
                          {log.attachment_name && (
                            <div className="font-mono text-[10px] text-royalBlue dark:text-blue-400">
                              File: {log.attachment_name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                              log.status === 'SENT'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-roseRed dark:text-rose-300'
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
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
                <div className="rounded-2xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocDarkCanvas p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slateDark dark:text-white flex items-center gap-2">
                      <Mail className="w-4 h-4 text-royalBlue" />
                      <span>
                        Email Preview — {inspectedLog.subject} (
                        {inspectedLog.delivery_mode === 'SANDBOX' ? 'Test Mode' : 'Gmail SMTP'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedLog(null)}
                      className="text-xs text-slate-500 hover:text-slateDark dark:hover:text-white cursor-pointer"
                    >
                      Close Preview
                    </button>
                  </div>
                  <iframe
                    title="Email Preview"
                    srcDoc={inspectedLog.rendered_html}
                    className="w-full h-72 rounded-xl border border-slate-200 dark:border-nocBorder bg-white"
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
