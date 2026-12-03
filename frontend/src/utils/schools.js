// Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu
export const normalizeText = (s = '') =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

// Đang xem cả nước (không lọc)?
export const isCountry = (sel) => !sel || (!sel.school && !sel.province && !sel.region)

// Tham số gửi lên API để lọc bài đăng theo khu vực
export const areaParams = (sel) => {
    if (!sel) return {}
    if (sel.school) return { school: sel.school, ...(sel.nearby ? { nearby: 1 } : {}) }
    if (sel.province) return { province: sel.province }
    if (sel.region) return { region: sel.region }
    return {}
}

/**
 * Mô tả khu vực đang chọn. geo = state.school (gồm schools, provinces, regions).
 * Trả về { title, short, hint, icon }.
 */
export const areaLabel = (geo, sel) => {
    const { schools = [], provinces = [], regions = [] } = geo || {}
    if (isCountry(sel)) {
        return { icon: '🇻🇳', title: 'cả nước', short: 'Cả nước', hint: 'Đang xem bài đăng từ mọi tỉnh, thành phố.' }
    }
    if (sel.school) {
        const s = schools.find((x) => x.id === sel.school)
        if (!s) return { icon: '🏫', title: 'khu vực đã chọn', short: 'Khu vực', hint: '' }
        const p = provinces.find((x) => x.id === s.provinceId)
        const n = s.nearby.length
        return sel.nearby && n > 0
            ? { icon: '🏫', title: `${s.name} và ${n} trường lân cận`, short: `${s.shortName} + ${n} trường lân cận`, hint: `Đang xem ${s.name} cùng ${n} trường lân cận${p ? ` (${p.name})` : ''}.` }
            : { icon: '🏫', title: s.name, short: s.shortName, hint: `Chỉ xem bài đăng của ${s.name}${p ? ` (${p.name})` : ''}.` }
    }
    if (sel.province) {
        const p = provinces.find((x) => x.id === sel.province)
        if (!p) return { icon: '📍', title: 'tỉnh đã chọn', short: 'Tỉnh/thành', hint: '' }
        return { icon: '📍', title: p.name, short: p.name, hint: `Đang xem bài đăng tại ${p.name}${p.former?.length ? ` (gồm ${p.former.join(', ')})` : ''}.` }
    }
    const r = regions.find((x) => x.id === sel.region)
    return r
        ? { icon: '🧭', title: r.name, short: r.name, hint: `Đang xem bài đăng ở ${r.name} (${r.provinceCount} tỉnh, thành phố).` }
        : { icon: '🧭', title: 'miền đã chọn', short: 'Miền', hint: '' }
}