import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { FileSpreadsheet, FileText, Download, Sparkles, Clock } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../ui/Buttons'
import { aiApi, departmentsApi, programsApi, semestersApi, subjectsApi } from '../../services/api'
import { useAuth } from '../../modules/auth/AuthContext'

export function ReportGeneratorPanel() {
  const { user } = useAuth()
  const role = user?.role === 'employee' ? 'faculty' : user?.role || 'admin'

  const [reportType, setReportType] = useState<any>(
    role === 'faculty' ? 'faculty_overview' : 'university'
  )
  const [format, setFormat] = useState<'pdf' | 'xlsx' | 'csv'>('pdf')
  const [departmentId, setDepartmentId] = useState('')
  const [programId, setProgramId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [depts, setDepts] = useState<any[]>([])
  const [progs, setProgs] = useState<any[]>([])
  const [sems, setSems] = useState<any[]>([])
  const [subs, setSubs] = useState<any[]>([])
  const [history, setHistory] = useState<any[]>([])
  const [activeReport, setActiveReport] = useState<any>(null)
  const [generating, setGenerating] = useState(false)

  const loadMetaAndHistory = async () => {
    try {
      const [hRes, subRes] = await Promise.all([
        aiApi.listReports(),
        role === 'faculty' ? subjectsApi.getMy() : subjectsApi.list({}),
      ])
      if (hRes.success) setHistory(hRes.data || [])
      if (subRes.success) setSubs(subRes.data || [])

      if (role === 'admin') {
        const [dRes, pRes, sRes] = await Promise.all([
          departmentsApi.list({}),
          programsApi.list({}),
          semestersApi.list({}),
        ])
        if (dRes.success) setDepts(dRes.data || [])
        if (pRes.success) setProgs(pRes.data || [])
        if (sRes.success) setSems(sRes.data || [])
      }
    } catch (_e) {}
  }

  useEffect(() => {
    loadMetaAndHistory()
  }, [role])

  const triggerDownload = async (reportId: string, fmt: 'pdf' | 'xlsx' | 'csv' | 'json') => {
    try {
      const blob = await aiApi.downloadReportBlob(reportId, fmt)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `unis_ai_report_${reportId}.${fmt}`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Downloaded ${fmt.toUpperCase()} report`)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Report download failed')
    }
  }

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const filters: any = {}
      if (departmentId) filters.departmentId = departmentId
      if (programId) filters.programId = programId
      if (semesterId) filters.semesterId = semesterId
      if (subjectId) filters.subjectId = subjectId
      if (fromDate) filters.from = fromDate
      if (toDate) filters.to = toDate

      const res = await aiApi.generateReport({
        reportType,
        format,
        filters,
      })
      if (res.success && res.data) {
        setActiveReport(res.data)
        toast.success('Verified AI Attendance Report generated')
        await loadMetaAndHistory()
        await triggerDownload(res.data._id || res.data.id, format)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to generate report')
    } finally {
      setGenerating(false)
    }
  }

  const reportOptions =
    role === 'faculty'
      ? [
          { value: 'faculty_overview', label: 'Faculty Attendance Overview' },
          { value: 'subject', label: 'Assigned Subject Report' },
          { value: 'student_risk', label: 'Class Student Risk Report' },
          { value: 'monthly', label: 'Monthly Turnout Summary' },
          { value: 'semester_prediction', label: 'Semester Prediction Report' },
        ]
      : [
          { value: 'university', label: 'University Attendance Report' },
          { value: 'department', label: 'Department Attendance Report' },
          { value: 'program', label: 'Program Attendance Report' },
          { value: 'subject', label: 'Subject Attendance Report' },
          { value: 'student_risk', label: 'Student Risk Assessment Report' },
          { value: 'faculty_overview', label: 'Faculty Attendance Overview' },
          { value: 'monthly', label: 'Monthly Attendance Report' },
          { value: 'semester_prediction', label: 'Semester Prediction Report' },
        ]

  return (
    <div className="space-y-5">
      <GlassCard className="p-5 space-y-4 border-violet-200/70">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7655E8]" /> AI Attendance &amp; Prediction Report Generator
            </h3>
            <p className="text-xs text-[#64748B]">
              Exports verified actual records separately from statistical baseline projections in PDF, Excel, or CSV formats.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
            >
              {reportOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
            >
              <option value="pdf">PDF Document (.pdf)</option>
              <option value="xlsx">Excel Workbook (.xlsx)</option>
              <option value="csv">CSV Spreadsheet (.csv)</option>
            </select>
          </div>

          {role === 'admin' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Department</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
                >
                  <option value="">All Departments</option>
                  {depts.map((d) => (
                    <option key={d._id || d.id} value={d._id || d.id}>
                      {d.code} – {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Program</label>
                <select
                  value={programId}
                  onChange={(e) => setProgramId(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
                >
                  <option value="">All Programs</option>
                  {progs.map((p) => (
                    <option key={p._id || p.id} value={p._id || p.id}>
                      {p.code} – {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Semester</label>
                <select
                  value={semesterId}
                  onChange={(e) => setSemesterId(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
                >
                  <option value="">All Semesters</option>
                  {sems.map((s) => (
                    <option key={s._id || s.id} value={s._id || s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
            >
              <option value="">All Authorized Subjects</option>
              {subs.map((s) => (
                <option key={s._id || s.id} value={s._id || s.id}>
                  {s.code} – {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#172033]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <PrimaryButton
            variant="violet"
            isLoading={generating}
            onClick={handleGenerate}
            icon={<Download className="w-4 h-4" />}
          >
            Generate &amp; Download {format.toUpperCase()} Report
          </PrimaryButton>
        </div>
      </GlassCard>

      {/* Preview of Latest Generated Report */}
      {activeReport?.payload && (
        <GlassCard className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#172033]">{activeReport.payload.title}</h4>
              <p className="text-[11px] text-[#64748B]">
                {activeReport.payload.dataSourceDescription}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SecondaryButton size="sm" onClick={() => triggerDownload(activeReport._id || activeReport.id, 'pdf')} icon={<FileText className="w-3.5 h-3.5" />}>
                PDF
              </SecondaryButton>
              <SecondaryButton size="sm" onClick={() => triggerDownload(activeReport._id || activeReport.id, 'xlsx')} icon={<FileSpreadsheet className="w-3.5 h-3.5" />}>
                Excel
              </SecondaryButton>
              <SecondaryButton size="sm" onClick={() => triggerDownload(activeReport._id || activeReport.id, 'csv')}>
                CSV
              </SecondaryButton>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-[#64748B]">
            <strong className="text-[#172033]">Methodology Disclosure: </strong>
            {activeReport.payload.predictionMethodology}
          </div>
        </GlassCard>
      )}

      {/* Report Archive */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-600" /> Access-Controlled Generated Report History
        </h3>
        {history.length === 0 ? (
          <p className="text-xs text-[#64748B]">No reports generated yet in this session.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((rep) => {
              const rid = rep._id || rep.id
              return (
                <div key={rid} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-[#172033]">{rep.title}</div>
                    <div className="text-[11px] text-[#64748B]">
                      Type: {rep.reportType} • Generated {new Date(rep.generatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <SecondaryButton size="sm" onClick={() => triggerDownload(rid, 'pdf')}>PDF</SecondaryButton>
                    <SecondaryButton size="sm" onClick={() => triggerDownload(rid, 'xlsx')}>XLSX</SecondaryButton>
                    <SecondaryButton size="sm" onClick={() => triggerDownload(rid, 'csv')}>CSV</SecondaryButton>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
