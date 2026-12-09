import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Sparkles,
  Send,
  X,
  Maximize2,
  Trash2,
  MessageSquare,
  ShieldCheck,
  History,
  Loader2,
  Plus,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { GlassCard } from '../ui/GlassCard'
import { aiApi } from '../../services/api'
import { useAuth } from '../../modules/auth/AuthContext'
import { cn } from '../utils/cn'

interface CopilotMessage {
  role: 'user' | 'assistant'
  content: string
  intent?: string
  charts?: any[]
  tables?: any[]
  provenance?: {
    source?: string
    provider?: string
    scope?: string
    fallbackUsed?: boolean
  }
}

const SUGGESTED_BY_ROLE: Record<string, string[]> = {
  admin: [
    'Which students are below 75% attendance?',
    'Show students at high risk in CSE',
    'Which subjects have the lowest attendance?',
    'Show students with consecutive absences',
    'Generate an attendance summary for my department',
    'Which sections need faculty attention?',
  ],
  faculty: [
    'Which students are below 75% attendance?',
    'Which subjects have the lowest attendance?',
    'Show students with consecutive absences',
    'Predict attendance for the current semester',
    'Which sections need faculty attention?',
  ],
  student: [
    'Predict attendance for the current semester',
    'Which subjects have the lowest attendance?',
    'Compare this month attendance with last month',
    'What are my attendance recommendations?',
  ],
}

export function UniSIntelligenceCopilot({
  mode = 'workspace',
  onClose,
}: {
  mode?: 'panel' | 'workspace'
  onClose?: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const normalizedRole = user?.role === 'employee' ? 'faculty' : user?.role || 'student'
  const suggestions = SUGGESTED_BY_ROLE[normalizedRole] || SUGGESTED_BY_ROLE.student

  const [messages, setMessages] = useState<CopilotMessage[]>([])
  const [conversations, setConversations] = useState<any[]>([])
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const loadHistory = async () => {
    try {
      const res = await aiApi.listConversations()
      if (res.success) setConversations(res.data || [])
    } catch (_e) {}
  }

  useEffect(() => {
    loadHistory()
  }, [])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, sending])

  const sendQuestion = async (qText?: string) => {
    const question = (qText ?? input).trim()
    if (!question || sending) return
    setInput('')
    setErrorMsg(null)

    setMessages((prev) => [...prev, { role: 'user', content: question }])
    setSending(true)
    try {
      const res = await aiApi.chat({ question, conversationId: activeConvId })
      if (res.success && res.data) {
        setActiveConvId(res.data.conversationId)
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: res.data.answer,
            intent: res.data.intent,
            charts: res.data.charts,
            tables: res.data.tables,
            provenance: res.data.provenance,
          },
        ])
        loadHistory()
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Unable to process query at the moment'
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setSending(false)
    }
  }

  const openConversation = async (id: string) => {
    try {
      const res = await aiApi.getConversation(id)
      if (res.success && res.data) {
        setActiveConvId(res.data._id || res.data.id)
        setMessages(res.data.messages || [])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load conversation')
    }
  }

  const deleteConv = async (id: string) => {
    try {
      await aiApi.deleteConversation(id)
      if (activeConvId === id) {
        setActiveConvId(undefined)
        setMessages([])
      }
      loadHistory()
      toast.success('Conversation removed')
    } catch (_e) {}
  }

  const startNewChat = () => {
    setActiveConvId(undefined)
    setMessages([])
    setErrorMsg(null)
  }

  const renderMessageExtras = (msg: CopilotMessage) => (
    <div className="space-y-3 mt-2.5">
      {msg.tables?.map((t: any, idx: number) => (
        <div key={idx} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-[#172033]">
            {t.title}
          </div>
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-50/70 text-[#64748B]">
              <tr>
                {t.columns.map((c: string) => (
                  <th key={c} className="px-2.5 py-1.5 font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {t.rows.map((r: any[], rIdx: number) => (
                <tr key={rIdx}>
                  {r.map((cell: any, cIdx: number) => (
                    <td key={cIdx} className="px-2.5 py-1.5 font-medium text-[#172033]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {msg.charts?.map((ch: any, idx: number) => (
        <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-white">
          <div className="text-[11px] font-bold text-[#172033] mb-2">{ch.title}</div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {ch.type === 'line' ? (
                <LineChart data={ch.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey={ch.xKey} tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey={ch.yKey} stroke="#7655E8" strokeWidth={2} />
                </LineChart>
              ) : (
                <BarChart data={ch.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey={ch.xKey} tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey={ch.yKey} fill="#7655E8" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      ))}

      {msg.provenance && (
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#64748B]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200/70 font-semibold">
            <ShieldCheck className="w-3 h-3" /> Scope: {msg.provenance.scope}
          </span>
          <span>Source: {msg.provenance.source}</span>
          <span>• Engine: {msg.provenance.provider}</span>
          {msg.provenance.fallbackUsed && <span className="text-amber-700">(Safe local fallback active)</span>}
        </div>
      )}
    </div>
  )

  return (
    <div
      className={cn(
        'grid gap-4',
        mode === 'workspace' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1 h-full'
      )}
    >
      {/* Conversation History Sidebar (Workspace Mode Only) */}
      {mode === 'workspace' && (
        <GlassCard className="lg:col-span-4 p-4 flex flex-col max-h-[640px]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#172033]">
              <History className="w-4 h-4 text-[#7655E8]" /> Saved Sessions
            </div>
            <button
              onClick={startNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-50 text-[#7655E8] border border-violet-200 text-xs font-bold hover:bg-violet-100"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2">
            {conversations.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">No prior conversations saved yet.</p>
            ) : (
              conversations.map((c) => {
                const cid = c._id || c.id
                return (
                  <div
                    key={cid}
                    className={cn(
                      'p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      activeConvId === cid
                        ? 'bg-violet-50 border-violet-200 text-[#4F46E5]'
                        : 'bg-white/70 border-slate-200/80 text-[#172033] hover:bg-white'
                    )}
                    onClick={() => openConversation(cid)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{c.title}</div>
                      <div className="text-[10px] text-[#64748B]">
                        {c.messages?.length || 0} messages
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        deleteConv(cid)
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="Delete conversation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </GlassCard>
      )}

      {/* Active Chat Panel */}
      <GlassCard
        className={cn(
          'flex flex-col p-0 overflow-hidden border-violet-200/80',
          mode === 'workspace' ? 'lg:col-span-8 h-[640px]' : 'h-full'
        )}
        hoverEffect={false}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#7655E8]/10 via-indigo-500/5 to-emerald-500/10 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#7655E8] to-[#4F46E5] text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#172033]">UniS Intelligence</div>
              <div className="text-[10px] text-[#64748B]">
                Permission-scoped verified attendance copilot ({normalizedRole})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'panel' && (
              <button
                onClick={() => {
                  onClose?.()
                  navigate(`/${normalizedRole}/copilot`)
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-[#7655E8]"
                title="Open Full Workspace"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Feed */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F5F7FA]/60">
          {messages.length === 0 && (
            <div className="space-y-3 py-2">
              <div className="p-3.5 rounded-2xl bg-white/85 border border-violet-200/70 text-xs text-[#172033] space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-[#7655E8]">
                  <MessageSquare className="w-4 h-4" /> Ask UniS Intelligence
                </div>
                <p className="text-[#64748B]">
                  Questions are classified, permission-checked, executed against verified backend analytics, and never execute raw database queries.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendQuestion(s)}
                    className="text-left px-3 py-1.5 rounded-full bg-white hover:bg-violet-50 border border-slate-200 hover:border-violet-300 text-[11px] font-semibold text-[#172033] transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div key={idx} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[90%] rounded-2xl px-4 py-3 text-xs shadow-xs',
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-[#7655E8] to-[#4F46E5] text-white'
                    : 'bg-white border border-slate-200/90 text-[#172033]'
                )}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {m.role === 'assistant' && renderMessageExtras(m)}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#7655E8] font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" /> Querying verified analytics tools...
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendQuestion()
          }}
          className="p-3 bg-white border-t border-slate-200/80 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about at-risk students, subjects, trends, or semester projections..."
            className="flex-1 py-2 px-3.5 rounded-full bg-slate-50 border border-slate-200 text-xs text-[#172033] focus:outline-none focus:border-[#7655E8]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="w-9 h-9 rounded-full bg-gradient-to-r from-[#7655E8] to-[#4F46E5] text-white flex items-center justify-center disabled:opacity-40 shadow-xs hover:scale-105 transition-transform"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </GlassCard>
    </div>
  )
}
