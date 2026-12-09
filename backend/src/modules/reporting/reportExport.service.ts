import PDFDocument from 'pdfkit'
import ExcelJS from 'exceljs'
import { reportingService } from './reporting.service'
import { ReportExportFormat } from '../../models/GeneratedReport.model'
import { systemConfigService } from '../adminOps/systemConfig.service'

function escapeCsvCell(val: any): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`
}

function escapeHtml(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const reportExportService = {
  async renderReportOutput(
    idOrCode: string,
    format: ReportExportFormat,
    actor: { userId: string; role: string; name?: string }
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const rep = await reportingService.getReportById(idOrCode, actor)
    const sysCfg = await systemConfigService.getConfig()
    const payload = rep.payload || {}
    const dateStamp = new Date(rep.generatedAt).toISOString().slice(0, 10)
    const cleanScope = String(rep.scope || 'report').replace(/[^a-z0-9_-]/gi, '_')
    const baseName = `unis_${cleanScope}_${dateStamp}_${rep.reportCode || 'export'}`
    const universityName = payload.universityName || sysCfg.universityName || 'UniS Campus University'

    if (format === 'json') {
      return {
        buffer: Buffer.from(JSON.stringify(payload, null, 2), 'utf8'),
        mimeType: 'application/json; charset=utf-8',
        filename: `${baseName}.json`,
      }
    }

    if (format === 'csv') {
      return {
        buffer: Buffer.from(this.buildCsvString(rep, payload, universityName), 'utf8'),
        mimeType: 'text/csv; charset=utf-8',
        filename: `${baseName}.csv`,
      }
    }

    if (format === 'html') {
      return {
        buffer: Buffer.from(this.buildPrintableHtml(rep, payload, universityName, sysCfg.brandTagline), 'utf8'),
        mimeType: 'text/html; charset=utf-8',
        filename: `${baseName}.html`,
      }
    }

    if (format === 'xlsx') {
      const buffer = await this.buildExcelBuffer(rep, payload, universityName)
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${baseName}.xlsx`,
      }
    }

    const pdfBuffer = await this.buildPdfBuffer(rep, payload, universityName, sysCfg)
    return {
      buffer: pdfBuffer,
      mimeType: 'application/pdf',
      filename: `${baseName}.pdf`,
    }
  },

  buildCsvString(rep: any, payload: any, universityName: string): string {
    const lines: string[] = [
      `# UniS - University Intelligence System`,
      `# ${universityName}`,
      `# Report Title: ${rep.title}`,
      `# Report Code: ${rep.reportCode}`,
      `# Generated At: ${new Date(rep.generatedAt).toISOString()}`,
      `# Filters: ${JSON.stringify(rep.filters || {})}`,
      '',
    ]

    if (payload.kind === 'report_card') {
      lines.push(
        `Student,ERP_ID,Department,Program,Semester,Section,OverallPercentage,EligibilityStatus`,
        [
          payload.student?.name,
          payload.student?.erpId,
          payload.student?.department,
          payload.student?.program,
          payload.student?.semester,
          payload.student?.section,
          payload.summary?.overallPercentage ?? 'N/A',
          payload.summary?.eligibilityStatus,
        ]
          .map(escapeCsvCell)
          .join(','),
        '',
        'SubjectCode,SubjectName,Conducted,Attended,Missed,Late,Percentage,ShortageWarning'
      )
      for (const s of payload.subjects || []) {
        lines.push(
          [s.code, s.name, s.conducted, s.attended, s.missed, s.late, s.percentage ?? 'N/A', s.shortageWarning ? 'Yes' : 'No']
            .map(escapeCsvCell)
            .join(',')
        )
      }
      lines.push(
        [
          'TOTAL',
          'All Enrolled Subjects',
          payload.summary?.conductedClasses || 0,
          payload.summary?.attendedClasses || 0,
          payload.summary?.missedClasses || 0,
          payload.summary?.lateCount || 0,
          payload.summary?.overallPercentage ?? 'N/A',
          '',
        ]
          .map(escapeCsvCell)
          .join(','),
        '',
        `# Notice: ${payload.academicExaminationNotice}`
      )
      return lines.join('\n')
    }

    const students = payload.studentComparison?.items || []
    lines.push('StudentName,ERP_ID,Department,Program,Semester,Section,Conducted,Attended,Present,Late,Absent,Excused,Attendance%,RiskLevel,Eligibility')
    for (const s of students) {
      lines.push(
        [
          s.name,
          s.erpId,
          s.departmentName,
          s.programCode,
          s.semesterNumber,
          s.section,
          s.conducted,
          s.attended,
          s.present,
          s.late,
          s.absent,
          s.excused,
          s.attendancePercentage ?? 'N/A',
          s.riskCategory,
          s.eligibilityStatus,
        ]
          .map(escapeCsvCell)
          .join(',')
      )
    }

    const sum = payload.summary || {}
    lines.push(
      [
        'SUMMARY TOTALS',
        '',
        '',
        '',
        '',
        '',
        sum.totalInstances || 0,
        sum.attendedInstances || 0,
        sum.statusDistribution?.present || 0,
        sum.statusDistribution?.late || 0,
        sum.statusDistribution?.absent || 0,
        sum.statusDistribution?.excused || 0,
        sum.overallAttendancePercentage ?? 'N/A',
        '',
        sum.eligibilitySummary?.status || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    )

    return lines.join('\n')
  },

  async buildExcelBuffer(rep: any, payload: any, universityName: string): Promise<Buffer> {
    const wb = new ExcelJS.Workbook()
    wb.creator = 'UniS – University Intelligence System'
    wb.created = new Date()

    const styleHeaderRow = (row: ExcelJS.Row) => {
      row.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } }
        cell.alignment = { vertical: 'middle', horizontal: 'left' }
      })
      row.height = 22
    }

    const styleTotalsRow = (row: ExcelJS.Row) => {
      row.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FF172033' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } }
      })
    }

    const summaryWs = wb.addWorksheet('Executive Summary')
    summaryWs.columns = [{ width: 32 }, { width: 58 }]
    summaryWs.addRows([
      ['UniS — University Intelligence System', rep.title],
      ['University', universityName],
      ['Report Reference Code', rep.reportCode],
      ['Generated At (UTC)', new Date(rep.generatedAt).toISOString()],
      ['Requested Scope', String(rep.scope).toUpperCase()],
      ['Applied Filters', JSON.stringify(rep.filters || {})],
      [],
    ])

    if (payload.kind === 'report_card') {
      summaryWs.addRows([
        ['Student Name', payload.student?.name],
        ['ERP ID', payload.student?.erpId],
        ['Department', payload.student?.department],
        ['Program & Semester', `${payload.student?.program} — Sem ${payload.student?.semester} (${payload.student?.section})`],
        ['Conducted Classes', payload.summary?.conductedClasses],
        ['Attended Classes', payload.summary?.attendedClasses],
        ['Missed Classes', payload.summary?.missedClasses],
        ['Overall Attendance (%)', payload.summary?.overallPercentage ?? 'Insufficient Data'],
        ['Eligibility Status', payload.summary?.eligibilityStatus],
        ['AI Risk Level', `${payload.riskAssessment?.riskCategory} (Score ${payload.riskAssessment?.riskScore}/100)`],
        ['Examination Marks Notice', payload.academicExaminationNotice],
      ])

      const subWs = wb.addWorksheet('Subject Breakdown')
      subWs.columns = [
        { width: 14 },
        { width: 34 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 16 },
        { width: 18 },
      ]
      const h = subWs.addRow(['Code', 'Subject Name', 'Conducted', 'Attended', 'Missed', 'Late', 'Attendance %', 'Shortage Warning'])
      styleHeaderRow(h)
      for (const s of payload.subjects || []) {
        subWs.addRow([
          s.code,
          s.name,
          s.conducted,
          s.attended,
          s.missed,
          s.late,
          s.percentage ?? 'N/A',
          s.shortageWarning ? 'YES (< Threshold)' : 'Safe',
        ])
      }
      const tot = subWs.addRow([
        'TOTAL',
        'Overall Subject Aggregate',
        payload.summary?.conductedClasses || 0,
        payload.summary?.attendedClasses || 0,
        payload.summary?.missedClasses || 0,
        payload.summary?.lateCount || 0,
        payload.summary?.overallPercentage ?? 'N/A',
        payload.summary?.eligibilityStatus || '',
      ])
      styleTotalsRow(tot)

      const mWs = wb.addWorksheet('Monthly Trend')
      mWs.columns = [{ width: 16 }, { width: 14 }, { width: 14 }, { width: 16 }]
      styleHeaderRow(mWs.addRow(['Month', 'Attended', 'Total', 'Attendance %']))
      for (const m of payload.monthlyTrend || []) {
        mWs.addRow([m.month, m.attended, m.total, m.percentage])
      }

      const arrBuf = await wb.xlsx.writeBuffer()
      return Buffer.from(arrBuf)
    }

    const s = payload.summary || {}
    summaryWs.addRows([
      ['Total Students Covered', s.totalStudents ?? 0],
      ['Total Sessions / Completed', `${s.totalSessions ?? 0} / ${s.completedSessions ?? 0}`],
      ['Attended / Total Record Instances', `${s.attendedInstances ?? 0} / ${s.totalInstances ?? 0}`],
      ['Overall Verified Attendance (%)', s.overallAttendancePercentage ?? 'Insufficient Data'],
      ['Present / Late / Absent / Excused', `${s.statusDistribution?.present || 0} / ${s.statusDistribution?.late || 0} / ${s.statusDistribution?.absent || 0} / ${s.statusDistribution?.excused || 0}`],
      ['Data Source', payload.dataSource || 'mongodb'],
      ['Month Comparison Note', payload.comparisons?.currentMonthVsPrevious?.note || ''],
      ['Semester Comparison Note', payload.comparisons?.currentSemesterVsPrevious?.note || ''],
    ])

    const stuWs = wb.addWorksheet('Student Attendance')
    stuWs.columns = [
      { width: 24 },
      { width: 16 },
      { width: 28 },
      { width: 14 },
      { width: 10 },
      { width: 12 },
      { width: 12 },
      { width: 10 },
      { width: 10 },
      { width: 14 },
      { width: 14 },
      { width: 18 },
    ]
    styleHeaderRow(
      stuWs.addRow([
        'Student Name',
        'ERP ID',
        'Department',
        'Program',
        'Section',
        'Conducted',
        'Attended',
        'Late',
        'Absent',
        'Attendance %',
        'Risk Level',
        'Eligibility',
      ])
    )
    const students = payload.studentComparison?.items || []
    for (const st of students) {
      stuWs.addRow([
        st.name,
        st.erpId,
        st.departmentName,
        st.programCode,
        st.section,
        st.conducted,
        st.attended,
        st.late,
        st.absent,
        st.attendancePercentage ?? 'Insufficient Data',
        st.riskCategory,
        st.eligibilityStatus,
      ])
    }
    const totRow = stuWs.addRow([
      'TOTAL / AGGREGATE',
      `${students.length} Students`,
      '',
      '',
      '',
      students.reduce((acc: number, x: any) => acc + (x.conducted || 0), 0),
      students.reduce((acc: number, x: any) => acc + (x.attended || 0), 0),
      students.reduce((acc: number, x: any) => acc + (x.late || 0), 0),
      students.reduce((acc: number, x: any) => acc + (x.absent || 0), 0),
      s.overallAttendancePercentage ?? 'N/A',
      '',
      s.eligibilitySummary?.status || '',
    ])
    styleTotalsRow(totRow)

    const orgWs = wb.addWorksheet('Depts Subjects Rooms')
    orgWs.columns = [{ width: 16 }, { width: 14 }, { width: 32 }, { width: 16 }, { width: 18 }]
    styleHeaderRow(orgWs.addRow(['Entity Type', 'Code', 'Name', 'Volume / Slots', 'Rate / Utilization %']))
    for (const d of payload.departments || []) {
      orgWs.addRow(['Department', d.code, d.name, d.conductedInstances, d.averageAttendance ?? 'N/A'])
    }
    for (const sub of payload.subjects || []) {
      orgWs.addRow(['Subject', sub.code, sub.name, sub.conductedInstances, sub.averageAttendance ?? 'N/A'])
    }
    for (const room of payload.classroomUtilization || []) {
      orgWs.addRow(['Classroom', room.code, room.name, `${room.scheduledWeeklySlots} slots`, room.utilizationPercentage])
    }

    const trendWs = wb.addWorksheet('Monthly & Faculty Activity')
    trendWs.columns = [{ width: 18 }, { width: 28 }, { width: 14 }, { width: 16 }, { width: 18 }]
    styleHeaderRow(trendWs.addRow(['Month / ERP', 'Label / Faculty Name', 'Attended / Completed', 'Total / Assigned', 'Rate %']))
    for (const m of payload.monthlyTrends || []) {
      trendWs.addRow([m.month, 'Monthly Turnout', m.attended, m.total, m.attendanceRate])
    }
    for (const f of payload.facultyActivity || []) {
      trendWs.addRow([f.erpId, f.name, f.completedSessions, f.assignedSubjectsCount, f.averageTurnoutPercentage ?? 'N/A'])
    }

    const arrBuf = await wb.xlsx.writeBuffer()
    return Buffer.from(arrBuf)
  },

  buildPrintableHtml(rep: any, payload: any, universityName: string, tagline?: string): string {
    const generatedStr = new Date(rep.generatedAt).toLocaleString()
    const isCard = payload.kind === 'report_card'
    const rowsHtml = isCard
      ? (payload.subjects || [])
          .map(
            (s: any) => `
          <tr>
            <td><strong>${escapeHtml(s.code)}</strong></td>
            <td>${escapeHtml(s.name)}</td>
            <td>${s.conducted}</td>
            <td>${s.attended}</td>
            <td>${s.missed}</td>
            <td>${s.percentage !== null ? `${s.percentage}%` : 'No Data'}</td>
            <td>${s.shortageWarning ? '<span class="badge warn">Shortage Warning</span>' : '<span class="badge ok">On Track</span>'}</td>
          </tr>`
          )
          .join('')
      : (payload.studentComparison?.items || [])
          .map(
            (st: any) => `
          <tr>
            <td><strong>${escapeHtml(st.name)}</strong></td>
            <td>${escapeHtml(st.erpId)}</td>
            <td>${escapeHtml(st.departmentName)}</td>
            <td>${escapeHtml(st.section)}</td>
            <td>${st.conducted}</td>
            <td>${st.attended}</td>
            <td>${st.attendancePercentage !== null ? `${st.attendancePercentage}%` : 'Insufficient Data'}</td>
            <td>${escapeHtml(st.riskCategory)}</td>
            <td>${escapeHtml(st.eligibilityStatus)}</td>
          </tr>`
          )
          .join('')

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(rep.title)} — UniS</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #172033; background: #F5F7FA; margin: 0; padding: 24px; }
  .sheet { max-width: 980px; margin: 0 auto; background: #fff; border-radius: 16px; border: 1px solid #E2E8F0; padding: 28px 32px; box-shadow: 0 8px 30px rgba(15,23,42,0.06); }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #10B981; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 20px; font-weight: 800; color: #047857; }
  .sub { font-size: 12px; color: #64748B; margin-top: 2px; }
  .meta { text-align: right; font-size: 11px; color: #64748B; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px; }
  .kpi { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px; }
  .kpi-label { font-size: 11px; color: #64748B; font-weight: 600; text-transform: uppercase; }
  .kpi-val { font-size: 20px; font-weight: 800; color: #172033; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
  th { background: #047857; color: #fff; text-align: left; padding: 9px 10px; }
  td { border-bottom: 1px solid #E2E8F0; padding: 8px 10px; }
  tr:nth-child(even) td { background: #F8FAFC; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
  .badge.ok { background: #D1FAE5; color: #047857; }
  .badge.warn { background: #FEE2E2; color: #B91C1C; }
  .notice { margin-top: 16px; padding: 10px 14px; border-radius: 10px; background: #F5F3FF; border: 1px solid #DDD6FE; font-size: 11px; color: #4C1D95; }
  .footer { margin-top: 22px; font-size: 11px; color: #64748B; display: flex; justify-content: space-between; border-top: 1px solid #E2E8F0; padding-top: 10px; }
  @media print { body { background: #fff; padding: 0; } .no-print { display: none; } .sheet { box-shadow: none; border: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">UniS — ${escapeHtml(universityName)}</div>
        <div style="font-size: 15px; font-weight: 700; margin-top: 4px;">${escapeHtml(rep.title)}</div>
        <div class="sub">${escapeHtml(tagline || 'Smart Campus. Smarter Learning.')} &bull; Filters: ${escapeHtml(JSON.stringify(rep.filters || {}))}</div>
      </div>
      <div class="meta">
        <div><strong>Report ID:</strong> ${escapeHtml(rep.reportCode)}</div>
        <div><strong>Generated:</strong> ${escapeHtml(generatedStr)}</div>
        <button class="no-print" onclick="window.print()" style="margin-top:8px;padding:6px 12px;border-radius:999px;background:#10B981;color:#fff;border:none;font-weight:700;cursor:pointer;">Print Report</button>
      </div>
    </div>
    <div class="kpis">
      ${
        isCard
          ? `
        <div class="kpi"><div class="kpi-label">Student</div><div class="kpi-val" style="font-size:15px;">${escapeHtml(payload.student?.name)} (${escapeHtml(payload.student?.erpId)})</div></div>
        <div class="kpi"><div class="kpi-label">Attendance</div><div class="kpi-val">${payload.summary?.overallPercentage ?? 'N/A'}%</div></div>
        <div class="kpi"><div class="kpi-label">Attended / Conducted</div><div class="kpi-val">${payload.summary?.attendedClasses || 0} / ${payload.summary?.conductedClasses || 0}</div></div>
        <div class="kpi"><div class="kpi-label">Eligibility</div><div class="kpi-val" style="font-size:15px;">${escapeHtml(payload.summary?.eligibilityStatus)}</div></div>
      `
          : `
        <div class="kpi"><div class="kpi-label">Overall Attendance</div><div class="kpi-val">${payload.summary?.overallAttendancePercentage ?? 'N/A'}%</div></div>
        <div class="kpi"><div class="kpi-label">Students Analyzed</div><div class="kpi-val">${payload.summary?.totalStudents || 0}</div></div>
        <div class="kpi"><div class="kpi-label">Completed Sessions</div><div class="kpi-val">${payload.summary?.completedSessions || 0}</div></div>
        <div class="kpi"><div class="kpi-label">At Shortage Risk</div><div class="kpi-val">${(payload.summary?.shortageDistribution?.borderline || 0) + (payload.summary?.shortageDistribution?.critical || 0)}</div></div>
      `
      }
    </div>
    <table>
      <thead>
        ${
          isCard
            ? '<tr><th>Code</th><th>Subject</th><th>Conducted</th><th>Attended</th><th>Missed</th><th>Rate %</th><th>Status</th></tr>'
            : '<tr><th>Student</th><th>ERP ID</th><th>Department</th><th>Sec</th><th>Conducted</th><th>Attended</th><th>Rate %</th><th>Risk</th><th>Eligibility</th></tr>'
        }
      </thead>
      <tbody>${rowsHtml || '<tr><td colspan="9">No attendance rows match the current filter selection.</td></tr>'}</tbody>
    </table>
    ${
      isCard
        ? `<div class="notice"><strong>Academic Separation Notice:</strong> ${escapeHtml(payload.academicExaminationNotice)}</div>`
        : `<div class="notice"><strong>Historical Comparison:</strong> ${escapeHtml(payload.comparisons?.currentMonthVsPrevious?.note || '')} | ${escapeHtml(payload.comparisons?.currentSemesterVsPrevious?.note || '')}</div>`
    }
    <div class="footer">
      <span>Generated by UniS Official Reporting Engine &bull; Verified Database Records</span>
      <span>${escapeHtml(universityName)}</span>
    </div>
  </div>
</body>
</html>`
  },

  async buildPdfBuffer(rep: any, payload: any, universityName: string, sysCfg: any): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const pdf = new PDFDocument({ margin: 42, size: 'A4', bufferPages: true })
      const chunks: Buffer[] = []
      pdf.on('data', (c: Buffer) => chunks.push(c))
      pdf.on('end', () => resolve(Buffer.concat(chunks)))
      pdf.on('error', reject)

      // Branded Header Banner
      pdf.rect(42, 36, 511, 58).fill('#ECFDF5')
      pdf.fontSize(15).fillColor('#047857').text(`UniS — ${universityName}`, 54, 46)
      pdf.fontSize(11).fillColor('#172033').text(rep.title, 54, 64)
      pdf
        .fontSize(8.5)
        .fillColor('#64748B')
        .text(
          `${sysCfg.brandTagline || 'Smart Campus. Smarter Learning.'}${sysCfg.logoUrl ? ` | Logo: ${sysCfg.logoUrl}` : ''} | Code: ${rep.reportCode} | Generated: ${new Date(rep.generatedAt).toISOString().slice(0, 19).replace('T', ' ')} UTC`,
          54,
          79
        )

      pdf.y = 108
      pdf.fontSize(8.5).fillColor('#475569').text(`Selected Filters: ${JSON.stringify(rep.filters || {})}`)
      pdf.moveDown(0.6)

      if (payload.kind === 'report_card') {
        const st = payload.student || {}
        const sm = payload.summary || {}
        pdf.fontSize(11.5).fillColor('#047857').text('1. Student Profile & Attendance Summary')
        pdf.moveDown(0.25)
        pdf.fontSize(9.5).fillColor('#172033')
        pdf.text(`Student: ${st.name} (${st.erpId})   |   Department: ${st.department}`)
        pdf.text(`Program: ${st.program}   |   Semester: ${st.semester}   |   Section: ${st.section}`)
        pdf.text(
          `Classes Conducted: ${sm.conductedClasses || 0}   |   Attended: ${sm.attendedClasses || 0}   |   Missed: ${sm.missedClasses || 0}`
        )
        pdf.text(
          `Overall Attendance: ${sm.overallPercentage ?? 'Insufficient Data'}%   |   Eligibility: ${sm.eligibilityStatus} (Min ${sm.requiredThreshold}%)   |   AI Risk: ${payload.riskAssessment?.riskCategory || 'LOW'}`
        )
        pdf.moveDown(0.7)

        // Subject Bar Visual (drawn directly via PDFKit)
        const subjects = (payload.subjects || []).slice(0, 8)
        if (subjects.length > 0) {
          pdf.fontSize(11).fillColor('#7655E8').text('2. Subject Attendance Visual Chart')
          pdf.moveDown(0.3)
          const chartStartY = pdf.y
          subjects.forEach((sub: any, idx: number) => {
            const rowY = chartStartY + idx * 16
            const pct = sub.percentage ?? 0
            pdf.fontSize(8).fillColor('#172033').text(`${sub.code}`, 46, rowY + 2, { width: 58 })
            pdf.rect(108, rowY + 2, 220, 9).fill('#E2E8F0')
            pdf
              .rect(108, rowY + 2, Math.max(2, (pct / 100) * 220), 9)
              .fill(pct >= (sm.requiredThreshold || 75) ? '#10B981' : pct >= 65 ? '#E9A23B' : '#E65362')
            pdf.fontSize(8).fillColor('#172033').text(`${sub.percentage !== null ? `${sub.percentage}%` : 'N/A'} (${sub.attended}/${sub.conducted})`, 336, rowY + 2)
          })
          pdf.y = chartStartY + subjects.length * 16 + 10
        }

        pdf.fontSize(11).fillColor('#047857').text('3. Enrolled Subjects Attendance Table')
        pdf.moveDown(0.3)
        for (const sub of payload.subjects || []) {
          pdf.fontSize(8.5).fillColor('#172033').text(
            `• ${sub.code} — ${sub.name}: ${sub.attended}/${sub.conducted} attended (${sub.missed} missed, ${sub.late} late) => ${sub.percentage ?? 'N/A'}% ${sub.shortageWarning ? '[SHORTAGE WARNING]' : '[OK]'}`
          )
        }
        pdf.moveDown(0.7)
        pdf.fontSize(8.5).fillColor('#5B21B6').text(`NOTE (Academic Integrity): ${payload.academicExaminationNotice}`)
      } else {
        const s = payload.summary || {}
        pdf.fontSize(11.5).fillColor('#047857').text('1. Executive Summary Statistics')
        pdf.moveDown(0.25)
        pdf.fontSize(9.5).fillColor('#172033')
        pdf.text(`• Overall Attendance Percentage: ${s.overallAttendancePercentage ?? 'Insufficient Data'}% (${s.attendedInstances || 0}/${s.totalInstances || 0} class instances)`)
        pdf.text(`• Total Students Evaluated: ${s.totalStudents || 0}   |   Completed Sessions: ${s.completedSessions || 0} / ${s.totalSessions || 0}`)
        pdf.text(
          `• Status Counts — Present: ${s.statusDistribution?.present || 0} | Late: ${s.statusDistribution?.late || 0} | Absent: ${s.statusDistribution?.absent || 0} | Excused: ${s.statusDistribution?.excused || 0}`
        )
        pdf.text(
          `• AI Risk Breakdown — Low: ${s.riskDistribution?.LOW || 0} | Moderate: ${s.riskDistribution?.MODERATE || 0} | High: ${s.riskDistribution?.HIGH || 0} | Critical: ${s.riskDistribution?.CRITICAL || 0}`
        )
        pdf.text(`• Historical Comparisons — ${payload.comparisons?.currentMonthVsPrevious?.note || ''} | ${payload.comparisons?.currentSemesterVsPrevious?.note || ''}`)
        pdf.moveDown(0.6)

        // Bar chart of subjects/departments
        const bars = (payload.departments?.length > 0 ? payload.departments : payload.subjects || []).slice(0, 7)
        if (bars.length > 0) {
          pdf.fontSize(11).fillColor('#7655E8').text('2. Comparative Attendance Bar Chart')
          pdf.moveDown(0.3)
          const cy = pdf.y
          bars.forEach((b: any, i: number) => {
            const ry = cy + i * 15
            const pct = b.averageAttendance ?? 0
            pdf.fontSize(8).fillColor('#172033').text(`${b.code || b.name}`, 46, ry + 1, { width: 95, ellipsis: true })
            pdf.rect(146, ry + 2, 210, 8).fill('#E2E8F0')
            pdf
              .rect(146, ry + 2, Math.max(2, (pct / 100) * 210), 8)
              .fill(pct >= (payload.requiredThreshold || 75) ? '#10B981' : '#E9A23B')
            pdf.fontSize(8).fillColor('#172033').text(`${b.averageAttendance !== null ? `${b.averageAttendance}%` : 'No Data'}`, 364, ry + 1)
          })
          pdf.y = cy + bars.length * 15 + 10
        }

        pdf.fontSize(11).fillColor('#047857').text('3. Student & Unit Attendance Records')
        pdf.moveDown(0.3)
        const rows = (payload.studentComparison?.items || []).slice(0, 35)
        if (rows.length === 0) {
          pdf.fontSize(9).fillColor('#64748B').text('No student attendance records match the active filter criteria.')
        } else {
          for (const st of rows) {
            pdf.fontSize(8.5).fillColor('#172033').text(
              `• ${st.name} (${st.erpId}, ${st.departmentName} - ${st.section}) — ${st.attended}/${st.conducted} (${st.attendancePercentage ?? 'N/A'}%) | Risk: ${st.riskCategory} | ${st.eligibilityStatus}`
            )
          }
        }
      }

      // Add page numbers & footer across all buffered pages
      const range = pdf.bufferedPageRange()
      for (let i = 0; i < range.count; i++) {
        pdf.switchToPage(range.start + i)
        const pageBottom = pdf.page.height - 34
        pdf
          .fontSize(8)
          .fillColor('#64748B')
          .text(
            `UniS — ${universityName} | Official Verified Report | Page ${i + 1} of ${range.count}`,
            42,
            pageBottom,
            { align: 'center', width: 511 }
          )
      }

      pdf.end()
    })
  },
}
