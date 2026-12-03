import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchSchools, setArea, setDefaultArea } from '../store/slices/schoolSlice'
import { areaLabel, isCountry, normalizeText } from '../utils/schools'

const REGION_ICON = { north: '⛰️', central: '🌊', south: '🌴' }

/**
 * Chọn khu vực xem bài đăng trên cả nước: Cả nước, theo miền, theo tỉnh/thành phố (34 đơn vị),
 * và (tuỳ chọn) thu hẹp theo trường đại học trong tỉnh đó, kèm hoặc không kèm trường lân cận.
 * Lựa chọn được lưu trong trình duyệt; lần đầu mặc định là tỉnh/thành phố của người dùng.
 */
export default function AreaSelector({ className = '' }) {
    const dispatch = useDispatch()
    const geo = useSelector((state) => state.school)
    const { schools, provinces, regions, loaded, selected, hasChoice } = geo
    const { user } = useSelector((state) => state.auth)

    const [open, setOpen] = useState(false)
    const [tab, setTab] = useState('province') // 'region' | 'province'
    const [query, setQuery] = useState('')
    const rootRef = useRef(null)

    useEffect(() => {
        dispatch(fetchSchools())
    }, [dispatch])

    // Lần đầu: mặc định xem tỉnh/thành phố của mình
    useEffect(() => {
        if (loaded && user && !hasChoice) dispatch(setDefaultArea(user.provinceId || 'hcm'))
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

    const toggleOpen = () => {
        if (!open) setTab(selected.region ? 'region' : 'province')
        setOpen((o) => !o)
    }

    const label = areaLabel(geo, selected)
    const regionName = (id) => regions.find((r) => r.id === id)?.name || ''
    const currentSchool = selected.school ? schools.find((s) => s.id === selected.school) : null
    const currentProvinceId = currentSchool ? currentSchool.provinceId : selected.province
    const provinceSchools = currentProvinceId ? schools.filter((s) => s.provinceId === currentProvinceId) : []
    const myProvinceId = user?.provinceId

    const list = useMemo(() => {
        const q = normalizeText(query.trim())
        const filtered = q
            ? provinces.filter((p) => normalizeText(`${p.name} ${p.former.join(' ')} ${regionName(p.region)}`).includes(q))
            : provinces
        return [...filtered].sort((a, b) => {
            if (a.id === myProvinceId) return -1
            if (b.id === myProvinceId) return 1
            return a.name.localeCompare(b.name, 'vi')
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [provinces, regions, query, myProvinceId])

    const chooseCountry = () => { dispatch(setArea({})); setOpen(false) }
    const chooseRegion = (id) => { dispatch(setArea({ region: id })); setOpen(false) }
    const chooseProvince = (id) => dispatch(setArea({ province: id }))
    const chooseSchool = (id) =>
        id
            ? dispatch(setArea({ school: id, nearby: selected.nearby }))
            : dispatch(setArea({ province: currentProvinceId }))
    const toggleNearby = () => dispatch(setArea({ school: selected.school, nearby: !selected.nearby }))

    const scope = isCountry(selected) ? 'country' : selected.region ? 'region' : 'province'

    return (
        <div ref={rootRef} className={`relative inline-block ${className}`}>
            <button
                type="button"
                onClick={toggleOpen}
                aria-haspopup="dialog"
                aria-expanded={open}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-gray-800 border border-orange-200 dark:border-gray-700 text-sm font-semibold text-gray-800 dark:text-gray-100 shadow-sm hover:border-orange-400 transition-colors"
            >
                <span>{label.icon}</span>
                <span className="max-w-[16rem] truncate">{label.short}</span>
                <svg className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Chọn khu vực"
                    className="absolute left-0 z-30 mt-2 w-[24rem] max-w-[92vw] rounded-2xl bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-2xl overflow-hidden"
                >
                    {/* Phạm vi */}
                    <div className="p-3 border-b border-gray-100 dark:border-gray-700">
                        <div className="inline-flex w-full rounded-xl bg-gray-100 dark:bg-gray-900/60 p-1">
                            {[
                                { id: 'country', label: '🇻🇳 Cả nước' },
                                { id: 'region', label: 'Theo miền' },
                                { id: 'province', label: 'Tỉnh / Thành phố' }
                            ].map((t) => {
                                const active = t.id === 'country' ? scope === 'country' : tab === t.id
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => (t.id === 'country' ? chooseCountry() : setTab(t.id))}
                                        className={`flex-1 px-2 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                                            active
                                                ? 'bg-white dark:bg-gray-700 text-orange-600 dark:text-orange-300 shadow-sm'
                                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* ===== Theo miền ===== */}
                    {tab === 'region' && (
                        <div className="p-3 space-y-2">
                            {regions.map((r) => {
                                const active = selected.region === r.id
                                return (
                                    <button
                                        key={r.id}
                                        type="button"
                                        onClick={() => chooseRegion(r.id)}
                                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${
                                            active
                                                ? 'border-orange-400 bg-orange-50 dark:bg-orange-500/10'
                                                : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                                        }`}
                                    >
                                        <span className="text-2xl">{REGION_ICON[r.id] || '🧭'}</span>
                                        <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-gray-900 dark:text-white">{r.name}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">{r.provinceCount} tỉnh, thành phố</span>
                    </span>
                                        <span className="text-xs text-gray-400 shrink-0">{r.postCount} bài</span>
                                    </button>
                                )
                            })}
                        </div>
                    )}

                    {/* ===== Theo tỉnh / thành phố ===== */}
                    {tab === 'province' && (
                        <>
                            <div className="px-3 pt-3">
                                <input
                                    autoFocus
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Tìm tỉnh, thành phố (cả tên cũ, vd: Bình Dương)"
                                    aria-label="Tìm tỉnh, thành phố"
                                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                                />
                            </div>

                            <ul className="max-h-56 overflow-y-auto py-2" role="listbox" aria-label="Tỉnh, thành phố">
                                {list.map((p) => {
                                    const active = currentProvinceId === p.id
                                    return (
                                        <li key={p.id}>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={active}
                                                onClick={() => chooseProvince(p.id)}
                                                className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                                                    active ? 'bg-orange-50 dark:bg-orange-500/10' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                                                }`}
                                            >
                        <span className="w-8 h-8 shrink-0 rounded-lg bg-orange-100 dark:bg-orange-500/20 flex items-center justify-center text-base">
                          {p.type === 'city' ? '🏙️' : '🏞️'}
                        </span>
                                                <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">
                            {p.name}
                              {p.id === myProvinceId && (
                                  <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 align-middle">Của tôi</span>
                              )}
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                            {p.former.length ? `Gồm ${p.former.join(', ')}` : regionName(p.region)}
                          </span>
                        </span>
                                                <span className="text-xs text-gray-400 shrink-0">{p.postCount} bài</span>
                                            </button>
                                        </li>
                                    )
                                })}
                                {list.length === 0 && (
                                    <li className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">Không tìm thấy tỉnh, thành phố phù hợp</li>
                                )}
                            </ul>

                            {/* Thu hẹp theo trường trong tỉnh đã chọn */}
                            {currentProvinceId && (
                                <div className="border-t border-gray-100 dark:border-gray-700 px-3 py-3 bg-gray-50/60 dark:bg-gray-900/30">
                                    <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                                        Trường đại học tại {provinces.find((p) => p.id === currentProvinceId)?.name}
                                    </p>

                                    {provinceSchools.length === 0 ? (
                                        <p className="text-xs text-gray-500 dark:text-gray-400">Chưa có trường nào trong danh sách. Bài đăng vẫn hiển thị theo tỉnh, thành phố.</p>
                                    ) : (
                                        <>
                                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                                <button
                                                    type="button"
                                                    onClick={() => chooseSchool(null)}
                                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                                        !selected.school
                                                            ? 'bg-orange-500 border-orange-500 text-white'
                                                            : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-orange-300'
                                                    }`}
                                                >
                                                    Tất cả trường
                                                </button>
                                                {provinceSchools.map((s) => (
                                                    <button
                                                        key={s.id}
                                                        type="button"
                                                        title={s.name}
                                                        onClick={() => chooseSchool(s.id)}
                                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                                            selected.school === s.id
                                                                ? 'bg-orange-500 border-orange-500 text-white'
                                                                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-orange-300'
                                                        }`}
                                                    >
                                                        {s.shortName}
                                                    </button>
                                                ))}
                                            </div>

                                            {currentSchool && currentSchool.nearby.length > 0 && (
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={selected.nearby}
                                                    onClick={toggleNearby}
                                                    className="mt-3 w-full flex items-center justify-between gap-3 text-left"
                                                >
                          <span>
                            <span className="block text-sm font-bold text-gray-900 dark:text-white">Gồm các trường lân cận</span>
                            <span className="block text-xs text-gray-500 dark:text-gray-400">+{currentSchool.nearby.length} trường gần {currentSchool.shortName}</span>
                          </span>
                                                    <span className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${selected.nearby ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
                            <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${selected.nearby ? 'left-[18px]' : 'left-0.5'}`} />
                          </span>
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-gray-100 dark:border-gray-700">
                        <span className="text-xs text-gray-500 dark:text-gray-400 truncate">{label.hint}</span>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="shrink-0 px-4 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold"
                        >
                            Xong
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}