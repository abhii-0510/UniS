import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Megaphone, Pin, Calendar, Paperclip, CheckCircle2, Search } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { announcementsApi } from '../../services/api'

export function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [selected, setSelected] = useState<any>(null)
  const [search, setSearch] = useState('')
  const [targetType, setTargetType] = useState('ALL')
  const [loading, setLoading] = useState(true)

  const loadAnnouncements = async () => {
    setLoading(true)
    try {
      const res = await announcementsApi.list({
        search: search.trim() || undefined,
        targetType: targetType === 'ALL' ? undefined : targetType,
      })
      if (res.success) {
        setAnnouncements(res.data || [])
        if (res.data?.length > 0 && !selected) setSelected(res.data[0])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load announcements')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnnouncements()
  }, [search, targetType])

  const handleAcknowledge = async (ann: any) => {
    const id = ann._id || ann.id
    try {
      const res = await announcementsApi.acknowledge(id)
      if (res.success) {
        toast.success('Read acknowledgement recorded')
        setAnnouncements((prev) =>
          prev.map((a) =>
            (a._id || a.id) === id
              ? { ...a, acknowledgedByMe: true, acknowledgementCount: res.data.acknowledgementCount }
              : a
          )
        )
        if ((selected?._id || selected?.id) === id) {
          setSelected({
            ...selected,
            acknowledgedByMe: true,
            acknowledgementCount: res.data.acknowledgementCount,
          })
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to acknowledge announcement')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="University Announcements & Circulars"
        subtitle="Verified institutional notices, departmental circulars, and class communications tailored to your enrollment."
        badge={`${announcements.length} Active`}
      />

      {/* Search & Scope Filter */}
      <GlassCard className="p-4 flex flex-col sm:flex-row gap-3 text-xs" hoverEffect={false}>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements by keyword..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200"
          />
        </div>
        <select
          value={targetType}
          onChange={(e) => setTargetType(e.target.value)}
          className="py-2 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
        >
          <option value="ALL">All Scopes</option>
          <option value="university">University-Wide</option>
          <option value="department">Department</option>
          <option value="subject">Subject</option>
          <option value="class">Class / Section</option>
        </select>
      </GlassCard>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Feed List */}
          <div className="lg:col-span-6 space-y-3">
            {announcements.length === 0 ? (
              <GlassCard className="p-8 text-center text-xs text-[#64748B]">
                No published announcements match your enrollment scope right now.
              </GlassCard>
            ) : (
              announcements.map((a) => {
                const aid = a._id || a.id
                const isSelected = (selected?._id || selected?.id) === aid
                return (
                  <GlassCard
                    key={aid}
                    onClick={() => setSelected(a)}
                    className={`p-4 cursor-pointer border transition-all ${
                      isSelected ? 'border-emerald-400 bg-emerald-50/35' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(a.publishAt).toLocaleDateString()} • {a.targetType.toUpperCase()}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {a.pinned && (
                          <span className="px-2 py-0.5 rounded-full bg-violet-100 text-[#7655E8] font-bold text-[10px] inline-flex items-center gap-1">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          a.priority === 'urgent'
                            ? 'bg-rose-100 text-rose-700'
                            : a.priority === 'high'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {a.priority}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-bold text-[#172033]">{a.title}</h3>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>By {a.createdBy?.name || 'UniS Administration'}</span>
                      <span>{a.acknowledgementCount || 0} read acknowledgements</span>
                    </div>
                  </GlassCard>
                )
              })
            )}
          </div>

          {/* Detail Pane */}
          <GlassCard className="lg:col-span-6 p-6 h-fit">
            {selected ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#7655E8]">
                  <Megaphone className="w-4 h-4" /> {selected.targetType.toUpperCase()} CIRCULAR
                </div>
                <h2 className="text-lg font-extrabold text-[#172033]">{selected.title}</h2>
                <div className="text-xs text-[#64748B]">
                  Published {new Date(selected.publishAt).toLocaleString()} by {selected.createdBy?.name || 'UniS Staff'}
                  {selected.expiresAt && ` • Expires ${new Date(selected.expiresAt).toLocaleDateString()}`}
                </div>

                {/* Safe sanitized rich formatted body rendered cleanly */}
                <div
                  className="text-xs sm:text-sm text-[#172033] leading-relaxed bg-white/80 p-4 rounded-2xl border border-slate-200/80 space-y-2 [&_a]:text-blue-600 [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: selected.content }}
                />

                {selected.attachments?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#172033]">Attachments:</div>
                    {selected.attachments.map((att: any, idx: number) => (
                      <a
                        key={idx}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#172033] mr-2"
                      >
                        <Paperclip className="w-3.5 h-3.5" /> {att.name}
                      </a>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-[#64748B]">
                    Acknowledged by {selected.acknowledgementCount || 0} recipient(s)
                  </span>
                  {selected.acknowledgedByMe ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4" /> Acknowledged
                    </span>
                  ) : (
                    <PrimaryButton size="sm" onClick={() => handleAcknowledge(selected)} icon={<CheckCircle2 className="w-4 h-4" />}>
                      Acknowledge Read
                    </PrimaryButton>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-[#64748B]">
                Select an announcement to view full details.
              </div>
            )}
          </GlassCard>
        </div>
      )}
    </div>
  )
}
