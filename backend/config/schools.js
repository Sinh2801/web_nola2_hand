// KHU VỰC CHO MẠNG XÃ HỘI: CẢ NƯỚC -> MIỀN -> TỈNH/THÀNH PHỐ -> TRƯỜNG ĐẠI HỌC
//
// - 34 tỉnh/thành phố theo cách sắp xếp đơn vị hành chính áp dụng từ 01/07/2025 (28 tỉnh + 6 thành phố).
//   `former` là các tỉnh cũ đã sáp nhập vào, dùng để người dùng tìm kiếm bằng tên cũ (vd: gõ "Bình Dương" ra TP. Hồ Chí Minh).
// - Trường đại học: chỉ cần thêm 1 dòng vào SCHOOLS (nhớ ghi provinceId). Trường nào cũng không bắt buộc,
//   bài đăng chỉ cần có tỉnh/thành phố.
// - "Trường lân cận" = các trường cùng một nhóm trong CLUSTERS.
// Thông tin trường mang tính minh họa, hãy chỉnh lại cho đúng thực tế của bạn.

const DEFAULT_PROVINCE = 'hcm';
const DEFAULT_SCHOOL = 'nlu';

const REGIONS = [
    { id: 'north',   name: 'Miền Bắc' },
    { id: 'central', name: 'Miền Trung - Tây Nguyên' },
    { id: 'south',   name: 'Miền Nam' }
];

const PROVINCES = [
    // ---- Miền Bắc (15) ----
    { id: 'hanoi',      name: 'Hà Nội',        type: 'city',     region: 'north', former: [] },
    { id: 'haiphong',   name: 'Hải Phòng',     type: 'city',     region: 'north', former: ['Hải Dương'] },
    { id: 'quangninh',  name: 'Quảng Ninh',    type: 'province', region: 'north', former: [] },
    { id: 'bacninh',    name: 'Bắc Ninh',      type: 'province', region: 'north', former: ['Bắc Giang'] },
    { id: 'hungyen',    name: 'Hưng Yên',      type: 'province', region: 'north', former: ['Thái Bình'] },
    { id: 'ninhbinh',   name: 'Ninh Bình',     type: 'province', region: 'north', former: ['Hà Nam', 'Nam Định'] },
    { id: 'phutho',     name: 'Phú Thọ',       type: 'province', region: 'north', former: ['Vĩnh Phúc', 'Hòa Bình'] },
    { id: 'thainguyen', name: 'Thái Nguyên',   type: 'province', region: 'north', former: ['Bắc Kạn'] },
    { id: 'tuyenquang', name: 'Tuyên Quang',   type: 'province', region: 'north', former: ['Hà Giang'] },
    { id: 'laocai',     name: 'Lào Cai',       type: 'province', region: 'north', former: ['Yên Bái'] },
    { id: 'caobang',    name: 'Cao Bằng',      type: 'province', region: 'north', former: [] },
    { id: 'langson',    name: 'Lạng Sơn',      type: 'province', region: 'north', former: [] },
    { id: 'dienbien',   name: 'Điện Biên',     type: 'province', region: 'north', former: [] },
    { id: 'laichau',    name: 'Lai Châu',      type: 'province', region: 'north', former: [] },
    { id: 'sonla',      name: 'Sơn La',        type: 'province', region: 'north', former: [] },
    // ---- Miền Trung - Tây Nguyên (11) ----
    { id: 'thanhhoa',   name: 'Thanh Hóa',     type: 'province', region: 'central', former: [] },
    { id: 'nghean',     name: 'Nghệ An',       type: 'province', region: 'central', former: [] },
    { id: 'hatinh',     name: 'Hà Tĩnh',       type: 'province', region: 'central', former: [] },
    { id: 'quangtri',   name: 'Quảng Trị',     type: 'province', region: 'central', former: ['Quảng Bình'] },
    { id: 'hue',        name: 'Huế',           type: 'city',     region: 'central', former: ['Thừa Thiên Huế'] },
    { id: 'danang',     name: 'Đà Nẵng',       type: 'city',     region: 'central', former: ['Quảng Nam'] },
    { id: 'quangngai',  name: 'Quảng Ngãi',    type: 'province', region: 'central', former: ['Kon Tum'] },
    { id: 'gialai',     name: 'Gia Lai',       type: 'province', region: 'central', former: ['Bình Định'] },
    { id: 'khanhhoa',   name: 'Khánh Hòa',     type: 'province', region: 'central', former: ['Ninh Thuận'] },
    { id: 'daklak',     name: 'Đắk Lắk',       type: 'province', region: 'central', former: ['Phú Yên'] },
    { id: 'lamdong',    name: 'Lâm Đồng',      type: 'province', region: 'central', former: ['Đắk Nông', 'Bình Thuận'] },
    // ---- Miền Nam (8) ----
    { id: 'hcm',        name: 'TP. Hồ Chí Minh', type: 'city',   region: 'south', former: ['Bình Dương', 'Bà Rịa - Vũng Tàu', 'Sài Gòn'] },
    { id: 'dongnai',    name: 'Đồng Nai',      type: 'province', region: 'south', former: ['Bình Phước'] },
    { id: 'tayninh',    name: 'Tây Ninh',      type: 'province', region: 'south', former: ['Long An'] },
    { id: 'cantho',     name: 'Cần Thơ',       type: 'city',     region: 'south', former: ['Sóc Trăng', 'Hậu Giang'] },
    { id: 'vinhlong',   name: 'Vĩnh Long',     type: 'province', region: 'south', former: ['Bến Tre', 'Trà Vinh'] },
    { id: 'dongthap',   name: 'Đồng Tháp',     type: 'province', region: 'south', former: ['Tiền Giang'] },
    { id: 'camau',      name: 'Cà Mau',        type: 'province', region: 'south', former: ['Bạc Liêu'] },
    { id: 'angiang',    name: 'An Giang',      type: 'province', region: 'south', former: ['Kiên Giang'] }
];

const SCHOOLS = [
    // ---- TP. Hồ Chí Minh (khu vực Thủ Đức / ĐHQG-HCM) ----
    { id: 'nlu',    code: 'NLU',    shortName: 'Nông Lâm',       name: 'Đại học Nông Lâm TP.HCM',                         provinceId: 'hcm', area: 'Linh Trung, Thủ Đức' },
    { id: 'hcmut',  code: 'HCMUT',  shortName: 'Bách khoa',      name: 'Đại học Bách khoa - ĐHQG-HCM',                    provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'hcmus',  code: 'HCMUS',  shortName: 'KH Tự nhiên',    name: 'Đại học Khoa học Tự nhiên - ĐHQG-HCM',            provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'ussh',   code: 'USSH',   shortName: 'KHXH&NV',        name: 'Đại học Khoa học Xã hội và Nhân văn - ĐHQG-HCM',  provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'uit',    code: 'UIT',    shortName: 'CNTT',           name: 'Đại học Công nghệ Thông tin - ĐHQG-HCM',          provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'iu',     code: 'IU',     shortName: 'Quốc tế',        name: 'Đại học Quốc tế - ĐHQG-HCM',                      provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'uel',    code: 'UEL',    shortName: 'Kinh tế - Luật', name: 'Đại học Kinh tế - Luật - ĐHQG-HCM',               provinceId: 'hcm', area: 'Khu ĐHQG-HCM, Đông Hòa' },
    { id: 'hcmute', code: 'HCMUTE', shortName: 'SP Kỹ thuật',    name: 'Đại học Sư phạm Kỹ thuật TP.HCM',                 provinceId: 'hcm', area: 'Linh Chiểu, Thủ Đức' },
    { id: 'hub',    code: 'HUB',    shortName: 'Ngân hàng',      name: 'Đại học Ngân hàng TP.HCM',                        provinceId: 'hcm', area: 'Linh Chiểu, Thủ Đức' },
    { id: 'hutech', code: 'HUTECH', shortName: 'HUTECH',         name: 'Đại học Công nghệ TP.HCM (HUTECH)',               provinceId: 'hcm', area: 'Khu Công nghệ cao, Thủ Đức' },
    { id: 'fpt',    code: 'FPTU',   shortName: 'FPT',            name: 'Đại học FPT TP.HCM',                              provinceId: 'hcm', area: 'Khu Công nghệ cao, Thủ Đức' },
    // ---- Một số trường ở các tỉnh/thành khác (ví dụ minh họa, thêm tùy ý) ----
    { id: 'hust',   code: 'HUST',   shortName: 'Bách khoa HN',   name: 'Đại học Bách khoa Hà Nội',                        provinceId: 'hanoi', area: 'Hai Bà Trưng' },
    { id: 'neu',    code: 'NEU',    shortName: 'Kinh tế Quốc dân', name: 'Đại học Kinh tế Quốc dân',                      provinceId: 'hanoi', area: 'Hai Bà Trưng' },
    { id: 'ftu',    code: 'FTU',    shortName: 'Ngoại thương',   name: 'Đại học Ngoại thương',                            provinceId: 'hanoi', area: 'Đống Đa' },
    { id: 'vnu',    code: 'VNU',    shortName: 'ĐHQG Hà Nội',    name: 'Đại học Quốc gia Hà Nội',                         provinceId: 'hanoi', area: 'Cầu Giấy' },
    { id: 'vmu',    code: 'VMU',    shortName: 'Hàng hải',       name: 'Đại học Hàng hải Việt Nam',                       provinceId: 'haiphong', area: 'Hải Phòng' },
    { id: 'tnu',    code: 'TNU',    shortName: 'ĐH Thái Nguyên', name: 'Đại học Thái Nguyên',                              provinceId: 'thainguyen', area: 'Thái Nguyên' },
    { id: 'hueuni', code: 'HUE',    shortName: 'ĐH Huế',         name: 'Đại học Huế',                                     provinceId: 'hue', area: 'Huế' },
    { id: 'ud',     code: 'UD',     shortName: 'ĐH Đà Nẵng',     name: 'Đại học Đà Nẵng',                                 provinceId: 'danang', area: 'Đà Nẵng' },
    { id: 'ctu',    code: 'CTU',    shortName: 'Cần Thơ',        name: 'Đại học Cần Thơ',                                 provinceId: 'cantho', area: 'Ninh Kiều' }
];

// Các nhóm trường ở gần nhau
const CLUSTERS = [
    { id: 'linh-trung',    name: 'Linh Trung - Đông Hòa (ĐHQG-HCM)', schools: ['nlu', 'hcmut', 'hcmus', 'ussh', 'uit', 'iu', 'uel'] },
    { id: 'linh-chieu',    name: 'Linh Chiểu - Linh Xuân',            schools: ['nlu', 'hcmute', 'hub'] },
    { id: 'cong-nghe-cao', name: 'Khu Công nghệ cao',                 schools: ['hutech', 'fpt'] },
    { id: 'ha-noi-trung-tam', name: 'Nội thành Hà Nội',               schools: ['hust', 'neu', 'ftu', 'vnu'] }
];

const SCHOOL_IDS = SCHOOLS.map((s) => s.id);
const PROVINCE_IDS = PROVINCES.map((p) => p.id);
const REGION_IDS = REGIONS.map((r) => r.id);

const isValidSchool = (id) => SCHOOL_IDS.includes(id);
const isValidProvince = (id) => PROVINCE_IDS.includes(id);
const isValidRegion = (id) => REGION_IDS.includes(id);
const getSchool = (id) => SCHOOLS.find((s) => s.id === id) || null;
const provinceOfSchool = (id) => getSchool(id)?.provinceId || null;
const provincesOfRegion = (regionId) => PROVINCES.filter((p) => p.region === regionId).map((p) => p.id);

// Các trường lân cận của một trường (không gồm chính nó)
const getNearby = (id) => {
    const set = new Set();
    for (const c of CLUSTERS) {
        if (c.schools.includes(id)) c.schools.forEach((s) => s !== id && set.add(s));
    }
    return [...set];
};

const isTrue = (v) => v === true || v === '1' || v === 1 || v === 'true';

// ---- Điều kiện truy vấn Mongo ----
// Bài cũ chưa có khu vực (không provinceId, không schoolId) được tính là của Nông Lâm / TP. Hồ Chí Minh.
const schoolQuery = (ids) => {
    const or = [{ schoolId: { $in: ids } }];
    if (ids.includes(DEFAULT_SCHOOL)) or.push({ provinceId: null, schoolId: null });
    return { $or: or };
};

const provinceQuery = (provinceIds) => {
    const schoolsIn = SCHOOLS.filter((s) => provinceIds.includes(s.provinceId)).map((s) => s.id);
    const or = [{ provinceId: { $in: provinceIds } }];
    if (schoolsIn.length) or.push({ provinceId: null, schoolId: { $in: schoolsIn } }); // bài có trường nhưng chưa có tỉnh
    if (provinceIds.includes(DEFAULT_PROVINCE)) or.push({ provinceId: null, schoolId: null });
    return { $or: or };
};

/**
 * Tạo điều kiện lọc theo khu vực từ query string.
 * Ưu tiên: school (kèm nearby) > province > region > không lọc (cả nước).
 * Giá trị không hợp lệ hoặc 'all' được bỏ qua.
 */
const buildAreaQuery = ({ school, nearby, province, region } = {}) => {
    if (school && isValidSchool(school)) {
        const ids = isTrue(nearby) ? [school, ...getNearby(school)] : [school];
        return schoolQuery(ids);
    }
    if (province && isValidProvince(province)) return provinceQuery([province]);
    if (region && isValidRegion(region)) return provinceQuery(provincesOfRegion(region));
    return null;
};

/**
 * Xác định khu vực (tỉnh + trường) của bài đăng khi tạo.
 * - Chọn trường: tỉnh lấy theo trường đó.
 * - Chỉ chọn tỉnh: không thuộc trường nào.
 * - Client không gửi gì: dùng khu vực của tác giả. Cuối cùng mặc định TP. Hồ Chí Minh.
 */
const resolvePostArea = ({ schoolId, provinceId } = {}, author = {}) => {
    let school = isValidSchool(schoolId) ? schoolId : null;
    let province = isValidProvince(provinceId) ? provinceId : null;
    if (school) province = provinceOfSchool(school);
    if (!school && !province && !schoolId && !provinceId) {
        school = author.schoolId && isValidSchool(author.schoolId) ? author.schoolId : null;
        province = isValidProvince(author.provinceId) ? author.provinceId : (school ? provinceOfSchool(school) : null);
    }
    return { schoolId: school, provinceId: province || DEFAULT_PROVINCE };
};

// Giữ lại để tương thích mã cũ
const buildSchoolQuery = (school, nearby) => buildAreaQuery({ school, nearby });

module.exports = {
    REGIONS, PROVINCES, SCHOOLS, CLUSTERS,
    SCHOOL_IDS, PROVINCE_IDS, REGION_IDS,
    DEFAULT_PROVINCE, DEFAULT_SCHOOL,
    isValidSchool, isValidProvince, isValidRegion,
    getSchool, provinceOfSchool, provincesOfRegion, getNearby,
    buildAreaQuery, buildSchoolQuery, resolvePostArea
};