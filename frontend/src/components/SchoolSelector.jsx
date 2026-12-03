import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchSchools, setArea, setDefaultArea } from '../store/slices/schoolSlice'
import { areaLabel, normalizeText } from '../utils/schools'

/**
 * Chọn khu vực (trường đại học) cho mạng xã hội: một trường cụ thể, kèm hoặc không kèm các trường lân cận,
 * hoặc tất cả khu vực. Lựa chọn được lưu trong trình duyệt; lần đầu mặc định theo trường của người dùng.
 */
export default function SchoolSelector({ className = '' }) {
    const dispatch = useDispatch()
    const { list, loaded, selected, hasChoice } = useSelector((state) => state.school)
    const { user } = useSelector((state) => state.auth)
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')
    const rootRef = useRef(null)

    useEffect(() => {
        dispatch(fetchSchools())
    }, [dispatch])

    // Lần đầu: mặc định xem trường của mình kèm các trường lân cận
    useEffect(() => {
        if (loaded && user && !hasChoice) dispatch(setDefaultArea(user.schoolId || 'nlu'))
    }, [loaded, user, hasChoice, dispatch])

    // Đóng khi bấm ra ngoài hoặc nhấn Esc
    useEffect(() => {
        if (!open) return
        const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false) }
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [open])

    const current = list.find((s) => s.id === selected.school)
    const label = areaLabel(list, selected)
    const mySchoolId = user?.schoolId

    const items = useMemo(() => {
        const q = normalizeText(query.trim())
        const filtered = q
            ? list.filter((s) => normalizeText(`${s.name} ${s.shortName} ${s.code} ${s.area}`).includes(q))
            : list
        // Trường của mình lên đầu
        return [...filtered].sort((a, b) => (a.id === mySchoolId ? -1 : b.id === mySchoolId ? 1 : 0))
    }, [list, query, mySchoolId])

    const choose = (school, nearby = selected.nearby) => {
        dispatch(setArea({ school, nearby }))
        if (school === 'all') setOpen(false)
    }

    return (
        <div ref={rootRef} className={`relative inline-block ${className}`}>
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-gray-800 border border-orange-200 dark:border-gray-700 text-sm font-semibold text-gray-800 dark:text-gray-100 shadow-sm hover:border-orange-400 transition-colors"
            >
                <span>{selected.school === 'all' ? '🌐' : '🏫'}</span>
                <span className="max-w-[16rem] truncate">{label.short}</span>
                <svg className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
            </button>

            {open && (
                <div className="absolute left-0 z-30 mt-2 w-[22rem] max-w-[92vw] rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-2xl overflow-hidden">
                    <div className="p-3 border-b border-gray-100 dark:border-gray-700">
                        <input
                            autoFocus
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Tìm trường đại học..."
                            aria-label="Tìm trường"
                            className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                        />
                    </div>

                    {/* Gồm trường lân cận */}
                    <button
                        type="button"
                        role="switch"
                        aria-checked={selected.nearby}
                        disabled={selected.school === 'all'}
                        onClick={() => choose(selected.school, !selected.nearby)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left border-b border-gray-100 dark:border-gray-700 hover:bg-orange-50/60 dark:hover:bg-gray-700/50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
            <span>
              <span className="block text-sm font-bold text-gray-900 dark:text-white">Gồm các trường lân cận</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {selected.school === 'all'
                    ? 'Chọn một trường để dùng tùy chọn này'
                    : current?.nearby?.length
                        ? `+${current.nearby.length} trường gần ${current.shortName}`
                        : 'Trường này chưa có trường lân cận'}
              </span>
            </span>
                        <span className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${selected.nearby && selected.school !== 'all' ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${selected.nearby && selected.school !== 'all' ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
                    </button>

                    <ul role="listbox" className="max-h-72 overflow-y-auto py-1">
                        {!query && (
                            <li>
                                <button
                                    type="button"
                                    role="option"
                                    aria-selected={selected.school === 'all'}
                                    onClick={() => choose('all')}
                                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${selected.school === 'all' ? 'bg-orange-50 dark:bg-orange-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
                                >
                                    <span className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-lg">🌐</span>
                                    <span className="text-sm font-bold text-gray-900 dark:text-white">Tất cả khu vực</span>
                                </button>
                            </li>
                        )}

                        {items.map((s) => {
                            const active = selected.school === s.id
                            return (
                                <li key={s.id}>
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={active}
                                        onClick={() => choose(s.id, selected.school === 'all' ? true : selected.nearby)}
                                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${active ? 'bg-orange-50 dark:bg-orange-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}
                                    >
                    <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-[10px] font-black ${active ? 'bg-orange-500 text-white' : 'bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300'}`}>
                      {s.code.slice(0, 5)}
                    </span>
                                        <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {s.name}
                          {s.id === mySchoolId && (
                              <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 align-middle">Trường của tôi</span>
                          )}
                      </span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{s.area}</span>
                    </span>
                                        <span className="text-xs text-gray-400 shrink-0">{s.postCount} bài</span>
                                    </button>
                                </li>
                            )
                        })}

                        {items.length === 0 && (
                            <li className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">Không tìm thấy trường phù hợp</li>
                        )}
                    </ul>
                </div>
            )}
        </div>
    )
}