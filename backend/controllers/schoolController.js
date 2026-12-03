const Post = require('../models/Post');
const {
    SCHOOLS, PROVINCES, REGIONS, CLUSTERS,
    DEFAULT_SCHOOL, DEFAULT_PROVINCE, getNearby, provinceOfSchool
} = require('../config/schools');

// @desc    Danh sách khu vực cả nước: miền, tỉnh/thành phố, trường đại học (kèm số bài đăng, trường lân cận)
// @route   GET /api/schools
// @access  Public
exports.getSchools = async (req, res) => {
    try {
        const rows = await Post.aggregate([
            { $match: { isApproved: true, status: 'available' } },
            { $group: { _id: { p: '$provinceId', s: '$schoolId' }, count: { $sum: 1 } } }
        ]);

        // Quy mỗi bài về (tỉnh, trường). Bài cũ chưa có khu vực tính là Nông Lâm / TP. Hồ Chí Minh.
        const provinceCount = new Map();
        const schoolCount = new Map();
        for (const r of rows) {
            let s = r._id.s || null;
            let p = r._id.p || (s ? provinceOfSchool(s) : null);
            if (!s && !p) { s = DEFAULT_SCHOOL; p = DEFAULT_PROVINCE; }
            if (p) provinceCount.set(p, (provinceCount.get(p) || 0) + r.count);
            if (s) schoolCount.set(s, (schoolCount.get(s) || 0) + r.count);
        }

        const provinces = PROVINCES.map((p) => ({ ...p, postCount: provinceCount.get(p.id) || 0 }));
        const regions = REGIONS.map((r) => ({
            ...r,
            provinceCount: provinces.filter((p) => p.region === r.id).length,
            postCount: provinces.filter((p) => p.region === r.id).reduce((n, p) => n + p.postCount, 0)
        }));
        const schools = SCHOOLS.map((s) => ({ ...s, nearby: getNearby(s.id), postCount: schoolCount.get(s.id) || 0 }));

        res.json({
            success: true,
            data: schools,          // giữ tên cũ để tương thích
            schools,
            provinces,
            regions,
            clusters: CLUSTERS,
            totalPosts: provinces.reduce((n, p) => n + p.postCount, 0)
        });
    } catch (error) {
        console.error('getSchools error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};