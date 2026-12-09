import React from 'react'
import { cn } from '../utils/cn'

export interface Column<T> {
  key: string
  header: string
  render?: (item: T) => React.ReactNode
  className?: string
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  isLoading?: boolean
  emptyMessage?: string
  onRowClick?: (item: T) => void
  keyExtractor?: (item: T) => string
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  isLoading,
  emptyMessage = 'No records found',
  onRowClick,
  keyExtractor = (item) => item.id || item._id,
}: DataTableProps<T>) {
  if (isLoading) {
    return (
      <div className="w-full bg-white/70 backdrop-blur-md rounded-2xl border border-white/80 p-6 space-y-4">
        <div className="h-6 bg-slate-200/60 rounded-md w-1/4 animate-pulse" />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-10 bg-slate-100/70 rounded-lg w-full animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="w-full overflow-hidden rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)]">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-[#172033]">
          <thead className="bg-[#F8FAFC]/80 text-xs font-semibold text-[#64748B] uppercase tracking-wider border-b border-slate-200/70">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={cn('px-5 py-3.5 whitespace-nowrap', col.className)}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-12 text-center text-[#64748B]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              data.map((item) => (
                <tr
                  key={keyExtractor(item)}
                  onClick={() => onRowClick && onRowClick(item)}
                  className={cn(
                    'transition-colors hover:bg-slate-50/70',
                    onRowClick && 'cursor-pointer'
                  )}
                >
                  {columns.map((col) => (
                    <td key={col.key} className={cn('px-5 py-4 whitespace-nowrap', col.className)}>
                      {col.render ? col.render(item) : item[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
