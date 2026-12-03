/**
 * Gán khu vực (tỉnh/thành phố, trường) cho bài đăng và người dùng chưa có.
 *  - Bài đăng gắn sản phẩm : tỉnh lấy theo Product.location, trường chọn trong tỉnh đó (nếu tỉnh có trường).
 *  - Bài đăng không gắn sản phẩm: lấy khu vực của tác giả.
 *  - Người dùng chưa có provinceId/schoolId: để mặc định (hcm / nlu).
 * Chạy:  node scripts/assignSchools.js
 */
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Post = require('../models/Post');
const Product = require('../models/Product');
const User = require('../models/User');
const { SCHOOLS, PROVINCE_IDS, DEFAULT_PROVINCE, DEFAULT_SCHOOL } = require('../config/schools');
const { provinceIdOfLocation } = require('../utils/locationProvince');

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const schoolsOf = (pid) => SCHOOLS.filter((s) => s.provinceId === pid);

async function run() {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nola2hand');

    // --- Người dùng ---
    const uRes = await User.updateMany(
        { $or: [{ provinceId: null }, { provinceId: { $exists: false } }] },
        { $set: { provinceId: DEFAULT_PROVINCE, schoolId: DEFAULT_SCHOOL } }
    );

    // --- Bài đăng ---
    const posts = await Post.find({ $or: [{ provinceId: null }, { provinceId: { $exists: false } }] })
        .select('_id userId productId provinceId schoolId').lean();
    const productIds = posts.map((p) => p.productId).filter(Boolean);
    const userIds = posts.map((p) => p.userId).filter(Boolean);
    const products = new Map((await Product.find({ _id: { $in: productIds } }).select('_id location').lean()).map((p) => [String(p._id), p]));
    const users = new Map((await User.find({ _id: { $in: userIds } }).select('_id provinceId schoolId').lean()).map((u) => [String(u._id), u]));

    const ops = [];
    for (const post of posts) {
        const product = post.productId && products.get(String(post.productId));
        const author = users.get(String(post.userId)) || {};
        let provinceId = product ? provinceIdOfLocation(product.location) : null;
        if (!provinceId && PROVINCE_IDS.includes(author.provinceId)) provinceId = author.provinceId;
        if (!provinceId) provinceId = DEFAULT_PROVINCE;
        const list = schoolsOf(provinceId);
        const schoolId = list.length ? pick(list).id : null;
        ops.push({ updateOne: { filter: { _id: post._id }, update: { $set: { provinceId, schoolId } } } });
    }
    for (let i = 0; i < ops.length; i += 500) await Post.bulkWrite(ops.slice(i, i + 500), { ordered: false });

    console.log(`   Người dùng được gán khu vực mặc định: ${uRes.modifiedCount}`);
    console.log(`   Bài đăng được gán tỉnh/thành: ${ops.length}`);

    // --- Thống kê ---
    const stats = await Post.aggregate([{ $group: { _id: '$provinceId', n: { $sum: 1 } } }]);
    console.log(`   Bài đăng phủ ${stats.filter((s) => s._id).length}/${PROVINCE_IDS.length} tỉnh/thành`);
}

run()
    .catch((e) => { console.error('❌', e.message); process.exitCode = 1; })
    .finally(async () => { if (mongoose.connection.readyState !== 0) await mongoose.disconnect(); });