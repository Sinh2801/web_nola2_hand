// Ghép tỉnh/thành giữa 2 hệ thống trong dự án:
//  - Sản phẩm  : Product.location = TÊN tỉnh/thành trong utils/provinces.js (vd 'Thành phố Hồ Chí Minh')
//  - Bài đăng / người dùng : provinceId trong config/schools.js (vd 'hcm')
const provinces = require('./provinces');
const { PROVINCES } = require('../config/schools');

const norm = (s) => String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(thanh pho|tp)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const idByNorm = new Map(PROVINCES.map((p) => [norm(p.name), p.id]));
const locationByNorm = new Map(provinces.map((l) => [norm(l), l]));

// 'Thành phố Hồ Chí Minh' -> 'hcm'
const provinceIdOfLocation = (location) => idByNorm.get(norm(location)) || null;

// 'hcm' -> 'Thành phố Hồ Chí Minh'
const locationOfProvinceId = (id) => {
    const p = PROVINCES.find((x) => x.id === id);
    return p ? (locationByNorm.get(norm(p.name)) || null) : null;
};

module.exports = { provinceIdOfLocation, locationOfProvinceId };