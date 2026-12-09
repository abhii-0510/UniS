import { v4 as uuidv4 } from 'uuid'
import PDFDocument from 'pdfkit'
import ExcelJS from 'exceljs'
import { AIReportModel, AIReportType } from '../../models/AIReport.model'
import { isDbConnected } from '../../config/db'
import { AppValidationError } from '../../services/academicService'
import { ActorContext, AnalyticsFilters } from './ai.types'
import { analyticsAggregationService, normalizeRole, phase4Store } from './analyticsAggregation.service'
import { riskPredictionService } from './riskPrediction.service'
import { recommendationService } from './recommendation.service'
import { systemConfigService } from '../adminOps/systemConfig.service'

const REPORT_TYPE_LABELS: Record<AIReportType, string> = {
  university: 'University Attendance Report',
  department: 'Department Attendance Report',
  program: 'Program Attendance Report',
  subject: 'Subject Attendance Report',
  student_risk: 'Student Attendance Risk Report',
  faculty_overview: 'Faculty Attendance Overview Report',
  monthly: 'Monthly Attendance Summary Report',
  semester_prediction: 'Semester Attendance Prediction Report',
}

export const reportGeneratorService = {
  async generateReport(
    actor: ActorContext,
    params: {
      reportType: AIReportType
      format?: 'json' | 'csv' | 'xlsx' | 'pdf'
      filters?: AnalyticsFilters
    }
  ) {
    const role = normalizeRole(actor.role)
    const reportType = params.reportType || 'university'
    const format = params.format || 'pdf'
    const filters = params.filters || {}

    if (role === 'student') {
      throw new AppValidationError(
        'Forbidden: Institutional AI report generation is restricted to faculty and administrators.',
        403
      )
    }

    if (
      role === 'faculty' &&
      (reportType === 'university' || reportType === 'department' || reportType === 'program')
    ) {
      throw new AppValidationError(
        'Forbidden: Faculty can only generate reports for assigned subjects, student risk within classes, or faculty overview.',
        403
      )
    }

    const [aggregates, riskRes, recRes] = await Promise.all([
      analyticsAggregationService.computeAggregates(actor, filters),
      riskPredictionService.listRiskStudents(actor, filters),
      recommendationService.generateInsightsAndRecommendations(actor, filters),
    ])

    const generatedAt = new Date()
    const reportId = `rep-${uuidv4().slice(0, 8)}`
    const title = `UniS ${REPORT_TYPE_LABELS[reportType] || 'Attendance Report'}`

    const studentRows = riskRes.students.map((s) => ({
      studentName: s.studentName,
      erpId: s.erpId,
      department: s.departmentName,
      section: s.section,
      conductedClasses: s.conductedClasses,
      attendedClasses: s.attendedClasses,
      currentAttendance: s.currentAttendance,
      predictedAttendance: s.predictedAttendance,
      riskCategory: s.riskCategory,
      riskScore: s.riskScore,
      modelVersion: s.modelVersion,
      dataKind: 'Actual + Baseline Projected',
    }))

    const sysCfg = await systemConfigService.getConfig().catch(() => null)
    const uniName = sysCfg?.universityName || process.env.UNIVERSITY_NAME || 'UniS Campus University'
    const uniShort = sysCfg?.universityShortName || process.env.UNIVERSITY_SHORT_NAME || 'UNIS'

    const payload = {
      reportId,
      title,
      reportType,
      universityName: uniName,
      universityShortName: uniShort,
      branding: `UniS – University Intelligence System (${uniName})`,
      generatedAt: generatedAt.toISOString(),
      generatedBy: actor.userId,
      filters,
      dataSourceDescription: `Computed directly from ${aggregates.dataSource} (${aggregates.totalConductedSessions} conducted sessions, ${aggregates.totalStudentsAnalyzed} analyzed students). Includes seed campus dataset: ${aggregates.includesSeedData ? 'Yes' : 'No'}.`,
      predictionMethodology:
        'Actual attendance rates reflect verified AttendanceRecord and completed AttendanceSession totals. Projected percentages use deterministic statistical baseline (baseline-rule-v1.0: 65% historical + 35% recent window over estimated timetable remaining sessions) and are clearly separated from actual recorded values.',
      summary: {
        totalStudentsAnalyzed: aggregates.totalStudentsAnalyzed,
        averageActualAttendance: aggregates.averageAttendance,
        totalConductedSessions: aggregates.totalConductedSessions,
        riskDistribution: riskRes.distribution,
      },
      departments: aggregates.departments,
      programs: aggregates.programs,
      subjects: aggregates.subjects,
      monthlyTrends: aggregates.monthlyTrends,
      students: studentRows,
      keyFindings: recRes.insights.slice(0, 6).map((i) => ({
        title: i.title,
        severity: i.severity,
        reason: i.reason,
        recommendation: i.recommendation,
      })),
    }

    const doc = {
      _id: reportId,
      id: reportId,
      generatedBy: actor.userId,
      reportType,
      title,
      filters,
      format,
      fileReference: `/api/ai/reports/${reportId}/download?format=${format}`,
      payload,
      dataSnapshotDate: generatedAt,
      generatedAt,
    }

    if (isDbConnected()) {
      try {
        const created = await AIReportModel.create({
          generatedBy: actor.userId,
          reportType,
          title,
          filters,
          format,
          fileReference: doc.fileReference,
          payload,
          dataSnapshotDate: generatedAt,
          generatedAt,
        })
        const json = created.toJSON()
        json.fileReference = `/api/ai/reports/${json._id}/download?format=${format}`
        return json
      } catch (_e) {}
    }

    phase4Store.reports.unshift(doc)
    if (phase4Store.reports.length > 50) phase4Store.reports.length = 50
    return doc
  },

  async listReports(actor: ActorContext) {
    const role = normalizeRole(actor.role)
    if (role === 'student') {
      throw new AppValidationError('Forbidden: Students cannot list institutional reports.', 403)
    }

    if (isDbConnected()) {
      const q = role === 'admin' ? {} : { generatedBy: actor.userId }
      return await AIReportModel.find(q).sort({ generatedAt: -1 }).limit(30).lean()
    }

    return phase4Store.reports
      .filter((r) => role === 'admin' || r.generatedBy === actor.userId)
      .map((r) => ({
        _id: r._id,
        id: r.id,
        generatedBy: r.generatedBy,
        reportType: r.reportType,
        title: r.title,
        filters: r.filters,
        format: r.format,
        fileReference: r.fileReference,
        dataSnapshotDate: r.dataSnapshotDate,
        generatedAt: r.generatedAt,
      }))
  },

  async getReportById(id: string, actor: ActorContext) {
    const role = normalizeRole(actor.role)
    if (role === 'student') {
      throw new AppValidationError('Forbidden: Access denied to institutional report.', 403)
    }

    let rep: any = null
    if (isDbConnected()) {
      rep = await AIReportModel.findById(id).lean()
    } else {
      rep = phase4Store.reports.find((r) => r._id === id || r.id === id) || null
    }
    if (!rep) throw new AppValidationError('Report not found.', 404)
    if (role !== 'admin' && String(rep.generatedBy) !== actor.userId) {
      throw new AppValidationError('Forbidden: You can only view reports you generated.', 403)
    }
    return rep
  },

  async renderReportBinary(
    id: string,
    format: 'pdf' | 'xlsx' | 'csv' | 'json',
    actor: ActorContext
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const rep = await this.getReportById(id, actor)
    const p = rep.payload
    const dateStamp = new Date(rep.generatedAt).toISOString().slice(0, 10)
    const baseName = `unis_${rep.reportType}_report_${dateStamp}`

    if (format === 'json') {
      return {
        buffer: Buffer.from(JSON.stringify(p, null, 2), 'utf8'),
        mimeType: 'application/json',
        filename: `${baseName}.json`,
      }
    }

    if (format === 'csv') {
      const lines: string[] = [
        `# ${p.title}`,
        `# ${p.branding}`,
        `# Generated: ${p.generatedAt}`,
        `# Data Source: ${p.dataSourceDescription}`,
        `# Methodology: ${p.predictionMethodology}`,
        `# Filters: ${JSON.stringify(p.filters)}`,
        '',
        'RecordType,StudentName,ERP_ID,Department,Section,Conducted_Actual,Attended_Actual,Actual_Percentage,Predicted_Percentage_Sim,Risk_Category,Risk_Score,Model_Version',
        ...p.students.map(
          (s: any) =>
            `"Actual+Simulated","${s.studentName}","${s.erpId}","${s.department}","${s.section}",${s.conductedClasses},${s.attendedClasses},${s.currentAttendance ?? 'N/A'},${s.predictedAttendance ?? 'N/A'},${s.riskCategory},${s.riskScore},"${s.modelVersion}"`
        ),
        '',
        'SubjectCode,SubjectName,Department,StudentCount,ConductedInstances,ActualAverageAttendance%',
        ...p.subjects.map(
          (sub: any) =>
            `"${sub.code}","${sub.name}","${sub.departmentName}",${sub.studentCount},${sub.conductedInstances},${sub.averageAttendance ?? 'N/A'}`
        ),
      ]
      return {
        buffer: Buffer.from(lines.join('\n'), 'utf8'),
        mimeType: 'text/csv; charset=utf-8',
        filename: `${baseName}.csv`,
      }
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook()
      wb.creator = 'UniS – University Intelligence System'
      wb.created = new Date()

      const overviewWs = wb.addWorksheet('Executive Summary')
      overviewWs.addRows([
        ['UniS – University Intelligence System', p.title],
        ['Institution', p.universityName ? `${p.universityName} (${p.universityShortName || 'UNIS'})` : 'UniS Campus University'],
        ['Generated At', p.generatedAt],
        ['Filters Applied', JSON.stringify(p.filters)],
        ['Data Source', p.dataSourceDescription],
        ['Methodology', p.predictionMethodology],
        [],
        ['Total Students Analyzed (Actual)', p.summary.totalStudentsAnalyzed],
        ['Average Actual Attendance (%)', p.summary.averageActualAttendance],
        ['Total Conducted Sessions (Actual)', p.summary.totalConductedSessions],
        ['Risk Low / Moderate / High / Critical', `${p.summary.riskDistribution.LOW} / ${p.summary.riskDistribution.MODERATE} / ${p.summary.riskDistribution.HIGH} / ${p.summary.riskDistribution.CRITICAL}`],
      ])

      const stuWs = wb.addWorksheet('Student Risk & Projections')
      stuWs.addRow([
        'Student Name',
        'ERP ID',
        'Department',
        'Section',
        'Conducted (Actual)',
        'Attended (Actual)',
        'Actual %',
        'Projected End % (Baseline Sim)',
        'Risk Level',
        'Risk Score',
        'Model Version',
      ])
      for (const s of p.students) {
        stuWs.addRow([
          s.studentName,
          s.erpId,
          s.department,
          s.section,
          s.conductedClasses,
          s.attendedClasses,
          s.currentAttendance ?? 'Insufficient Data',
          s.predictedAttendance ?? 'Insufficient Data',
          s.riskCategory,
          s.riskScore,
          s.modelVersion,
        ])
      }

      const subWs = wb.addWorksheet('Subject & Dept Breakdown')
      subWs.addRow(['Scope', 'Code', 'Name', 'Conducted Instances', 'Actual Average %'])
      for (const d of p.departments) {
        subWs.addRow(['Department', d.code, d.name, d.conductedInstances, d.averageAttendance ?? 'N/A'])
      }
      for (const sub of p.subjects) {
        subWs.addRow(['Subject', sub.code, sub.name, sub.conductedInstances, sub.averageAttendance ?? 'N/A'])
      }

      const recWs = wb.addWorksheet('Findings & Recommendations')
      recWs.addRow(['Title', 'Severity', 'Reason (Data Fact)', 'Recommendation'])
      for (const f of p.keyFindings) {
        recWs.addRow([f.title, f.severity, f.reason, f.recommendation])
      }

      const arrBuf = await wb.xlsx.writeBuffer()
      return {
        buffer: Buffer.from(arrBuf),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${baseName}.xlsx`,
      }
    }

    // Genuine binary PDF using PDFKit
    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const pdf = new PDFDocument({ margin: 45, size: 'A4' })
      const chunks: Buffer[] = []
      pdf.on('data', (c: Buffer) => chunks.push(c))
      pdf.on('end', () => resolve(Buffer.concat(chunks)))
      pdf.on('error', reject)

      pdf.fontSize(18).fillColor('#047857').text('UniS – University Intelligence System')
      pdf.fontSize(13).fillColor('#172033').text(p.title)
      pdf.fontSize(9).fillColor('#64748B').text(`${p.universityName || 'UniS Campus University'} • Generated ${p.generatedAt}`)
      pdf.moveDown(0.5)
      pdf.fontSize(9).fillColor('#172033').text(`Filters: ${JSON.stringify(p.filters)}`)
      pdf.text(`Data Source: ${p.dataSourceDescription}`)
      pdf.text(`Methodology: ${p.predictionMethodology}`)
      pdf.moveDown()

      pdf.fontSize(12).fillColor('#4F46E5').text('1. Executive Summary (Verified Actuals & Risk Breakdown)')
      pdf.fontSize(10).fillColor('#172033')
      pdf.text(`• Students Analyzed: ${p.summary.totalStudentsAnalyzed}`)
      pdf.text(`• Average Actual Attendance: ${p.summary.averageActualAttendance}%`)
      pdf.text(`• Conducted Sessions: ${p.summary.totalConductedSessions}`)
      pdf.text(
        `• Risk Distribution — Low: ${p.summary.riskDistribution.LOW} | Moderate: ${p.summary.riskDistribution.MODERATE} | High: ${p.summary.riskDistribution.HIGH} | Critical: ${p.summary.riskDistribution.CRITICAL}`
      )
      pdf.moveDown()

      pdf.fontSize(12).fillColor('#4F46E5').text('2. Student Risk & Projected Trajectory')
      pdf.fontSize(9).fillColor('#172033')
      if (p.students.length === 0) {
        pdf.text('No student records match the current filters.')
      } else {
        for (const s of p.students.slice(0, 25)) {
          pdf.text(
            `• ${s.studentName} (${s.erpId}, ${s.section}) — Actual: ${s.currentAttendance ?? 'N/A'}% (${s.attendedClasses}/${s.conductedClasses}) | Projected (Sim): ${s.predictedAttendance ?? 'N/A'}% | Risk: ${s.riskCategory} (${s.riskScore}/100)`
          )
        }
      }
      pdf.moveDown()

      pdf.fontSize(12).fillColor('#4F46E5').text('3. Key Findings & Recommended Interventions')
      pdf.fontSize(9).fillColor('#172033')
      for (const f of p.keyFindings) {
        pdf.text(`• [${f.severity.toUpperCase()}] ${f.title}`)
        pdf.fillColor('#64748B').text(`  Reason: ${f.reason} | Action: ${f.recommendation}`).fillColor('#172033')
      }

      pdf.end()
    })

    return {
      buffer: pdfBuffer,
      mimeType: 'application/pdf',
      filename: `${baseName}.pdf`,
    }
  },
}
