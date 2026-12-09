import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Cpu, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { aiApi } from '../../services/api'

export function ModelEvaluationPage() {
  const [status, setStatus] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [runningBench, setRunningBench] = useState(false)

  const loadStatus = async (withBenchmark = true) => {
    if (withBenchmark) setRunningBench(true)
    else setLoading(true)
    try {
      const res = await aiApi.getModelStatus(withBenchmark)
      if (res.success) setStatus(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to inspect ML model readiness')
    } finally {
      setLoading(false)
      setRunningBench(false)
    }
  }

  useEffect(() => {
    loadStatus(true)
  }, [])

  const syn = status?.syntheticEvaluation

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Governance & Evaluation"
        subtitle="Transparent separation between deterministic baseline rules, supervised ML data sufficiency gates, and offline temporal evaluation."
        badge={status?.modelVersion || 'baseline-rule-v1.0'}
        actions={
          <PrimaryButton size="sm" variant="violet" isLoading={runningBench} onClick={() => loadStatus(true)} icon={<RefreshCw className="w-3.5 h-3.5" />}>
            Run Temporal Benchmark Evaluation
          </PrimaryButton>
        }
      />

      {loading && !status ? (
        <LoadingSkeleton rows={5} />
      ) : status ? (
        <div className="space-y-5">
          {/* Live Production Model Status */}
          <GlassCard className="p-5 space-y-3 border-violet-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#7655E8]" />
                <h3 className="text-base font-bold text-[#172033]">Production Prediction Methodology Status</h3>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                status.supervisedModelEnabledInProduction
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {status.liveTrainingStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <div className="text-[#64748B]">Active Production Engine</div>
                <div className="font-bold text-[#172033] mt-0.5">{status.activeProductionModel}</div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <div className="text-[#64748B]">Live Student Histories (≥5 classes)</div>
                <div className="font-bold text-[#172033] mt-0.5">
                  {status.liveSamplesAvailable} / {status.minimumSamplesRequiredForSupervisedML} minimum required
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-slate-200">
                <div className="text-[#64748B]">Model Version</div>
                <div className="font-mono font-bold text-[#7655E8] mt-0.5">{status.modelVersion}</div>
              </div>
            </div>

            <p className="text-xs text-[#64748B] leading-relaxed">{status.explanation}</p>
          </GlassCard>

          {/* Synthetic Benchmark Panel (Explicitly Isolated from Production) */}
          {syn && (
            <GlassCard className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0" />
                <span>
                  <strong>Isolated Synthetic Benchmark ({syn.datasetType}):</strong> Used strictly for offline Logistic Regression pipeline validation (training date {new Date(syn.trainingDate).toLocaleDateString()}). <strong>Never</strong> mixed into university records or production predictions.
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <div className="text-[#64748B]">Accuracy</div>
                  <div className="text-lg font-extrabold text-[#172033]">{(syn.accuracy * 100).toFixed(1)}%</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <div className="text-[#64748B]">Precision</div>
                  <div className="text-lg font-extrabold text-[#172033]">{(syn.precision * 100).toFixed(1)}%</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <div className="text-[#64748B]">Recall (At-Risk Priority)</div>
                  <div className="text-lg font-extrabold text-emerald-700">{(syn.recall * 100).toFixed(1)}%</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <div className="text-[#64748B]">F1 Score</div>
                  <div className="text-lg font-extrabold text-[#7655E8]">{(syn.f1Score * 100).toFixed(1)}%</div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <div className="text-[#64748B]">Brier Calibration</div>
                  <div className="text-lg font-extrabold text-[#172033]">{syn.brierCalibrationScore}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-800">Temporal Split Check</div>
                  <div className="text-sm font-extrabold text-emerald-800 flex items-center gap-1 mt-1">
                    <ShieldCheck className="w-4 h-4" />
                    {syn.dataLeakageCheckPassed ? 'Zero Leakage' : 'Failed'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-[#172033]">
                    Held-Out Temporal Test Confusion Matrix (Train {syn.trainingDatasetSize} / Test {syn.testDatasetSize})
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                      True Positive (TP): {syn.confusionMatrix.tp}
                    </div>
                    <div className="p-2.5 rounded-lg bg-amber-100 text-amber-900 font-bold">
                      False Positive (FP): {syn.confusionMatrix.fp}
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-100 text-rose-900 font-bold">
                      False Negative (FN): {syn.confusionMatrix.fn}
                    </div>
                    <div className="p-2.5 rounded-lg bg-blue-100 text-blue-900 font-bold">
                      True Negative (TN): {syn.confusionMatrix.tn}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-[#172033]">Standardized Input Features &amp; Weights</div>
                  {syn.featureNames.map((fn: string, idx: number) => (
                    <div key={fn} className="flex justify-between font-mono text-[11px] text-[#172033]">
                      <span>{fn}</span>
                      <span className="font-bold">{syn.learnedWeights[idx]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </GlassCard>
          )}
        </div>
      ) : null}
    </div>
  )
}
