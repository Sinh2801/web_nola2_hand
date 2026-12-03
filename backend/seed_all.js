/**
 * NẠP LẠI TOÀN BỘ DỮ LIỆU DEMO CHỈ VỚI 1 LỆNH (NOLA2HAND)
 *
 *   npm run seed                      hỏi xác nhận, XÓA SẠCH database rồi nạp lại mọi thứ
 *   npm run seed -- --yes             như trên nhưng không hỏi
 *   npm run seed -- --yes --per-cell=2 --posts-per-province=12
 *   npm run seed:verify               chỉ kiểm tra dữ liệu có đồng bộ không (không ghi gì)
 *   node seed_all.js --from=coverage  chỉ chạy bước phủ tỉnh/danh mục + kiểm tra (KHÔNG xóa DB)
 *   node seed_all.js --from=products  chạy tiếp từ một bước (KHÔNG xóa DB), dùng khi 1 bước bị lỗi
 *   node seed_all.js --skip=reviews,follows   bỏ qua một số bước
 *   node seed_all.js --list           xem danh sách các bước
 *
 * Tùy chọn của bước "coverage" (phủ đủ tỉnh/thành):
 *   --per-cell=N             mỗi (tỉnh/thành x loại sản phẩm) có ít nhất N sản phẩm (mặc định 1)
 *   --posts-per-province=N   mỗi tỉnh/thành có ít nhất N bài đăng mạng xã hội       (mặc định 6)
 *
 * Vì sao chạy lại không còn lỗi "không đồng bộ":
 *   1. Xóa luôn database (dropDatabase) nên không còn dữ liệu mồ côi, không còn index cũ,
 *      rồi tạo lại index đúng theo model.
 *   2. Các bước chạy đúng thứ tự phụ thuộc: tài khoản -> sản phẩm -> đơn hàng/thanh toán -> phần còn lại.
 *   3. Ảnh sản phẩm tải về MỘT LẦN, lưu trong uploads/seed (kèm library.json). Các lần sau dùng lại.
 *   4. Bước "coverage": sau khi nạp xong, tự bù người bán, sản phẩm và bài đăng cho TẤT CẢ tỉnh/thành
 *      và TẤT CẢ danh mục, để lọc theo tỉnh/thành luôn có kết quả.
 *   5. Bước cuối kiểm tra chéo user / sản phẩm / đơn hàng / thanh toán / ảnh / phủ tỉnh và danh mục.
 */

const path = require('path');
const fs = require('fs');
const readline = require('readline');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/nola2hand';
const ARGS = process.argv.slice(2);
const hasFlag = (n) => ARGS.includes(`--${n}`);
const getOpt = (n) => {
    const a = ARGS.find((x) => x.startsWith(`--${n}=`));
    return a ? a.slice(n.length + 3) : null;
};
const csv = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
const numOpt = (name, def) => {
    const n = Number(getOpt(name));
    return Number.isFinite(n) && n >= 0 && getOpt(name) !== null ? n : def;
};

const isLocalUri = /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(URI);
const safeUri = URI.replace(/\/\/([^@/]+)@/, '//***@'); // ẩn user:password khi in ra

// ==========================================
// CÁC BƯỚC (theo thứ tự phụ thuộc)
// ==========================================
const STEPS = [
    { id: 'reset', title: 'Xóa sạch database và tạo lại index', fn: resetDatabase },
    { id: 'admin', title: 'Tài khoản admin', script: 'createAdmin.js' },
    { id: 'users', title: '20 người dùng + avatar', script: 'createMultipleUsers.js' },
    { id: 'shippers', title: '5 shipper', script: 'seed-shippers.js' },
    { id: 'demo', title: 'Tài khoản demo (seller / buyer / admin test)', script: 'createTestAccounts.js' },
    { id: 'vip', title: 'Gói thẻ VIP', script: 'scripts/seedVipPackages.js' },
    {
        id: 'products',
        title: '1000 sản phẩm + ảnh (tải 1 lần, lưu local)',
        script: 'seed_1000_products.js',
        env: { DOWNLOAD_IMAGES: process.env.DOWNLOAD_IMAGES || 'true' }
    },
    { id: 'orders', title: 'Đơn hàng + thanh toán (doanh thu tăng dần)', script: 'seed_payment.js' },
    { id: 'sample', title: 'Dữ liệu mẫu còn lại (đánh giá, bình luận, tin nhắn, bài đăng...)', script: 'seed_sample_data.js' },
    { id: 'reviews', title: 'Đánh giá demo độ tin cậy người bán', script: 'seed_demo_reviews.js', args: ['--no-ai'] },
    { id: 'follows', title: 'Đồng bộ follow', script: 'scripts/syncFollows.js' },
    { id: 'schools', title: 'Gán khu vực (tỉnh/thành phố, trường) cho người dùng và bài đăng', script: 'scripts/assignSchools.js' },
    { id: 'coverage', title: 'Phủ đủ mọi tỉnh/thành x danh mục x loại: bù sản phẩm, bài đăng', fn: balanceCoverage },
    { id: 'verify', title: 'Kiểm tra dữ liệu có đồng bộ', fn: verifyData }
];

// ==========================================
// TIỆN ÍCH
// ==========================================
const ask = (q) =>
    new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(q, (a) => { rl.close(); resolve(a.trim()); });
    });

const fmtMs = (ms) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫';
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randDate = (maxDays = 90) => new Date(Date.now() - Math.random() * maxDays * 864e5);

function loadAllModels() {
    const dir = path.join(__dirname, 'models');
    for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.js')) require(path.join(dir, f));
    }
}

function loadAreas() {
    try {
        return require('./config/schools');
    } catch (_) {
        return null;
    }
}

// Lấy mã trường thuộc một tỉnh (nếu config/schools.js có SCHOOLS kèm provinceId)
function schoolIdsOf(areas, provinceId) {
    const list = Array.isArray(areas && areas.SCHOOLS) ? areas.SCHOOLS : [];
    return list
        .filter((s) => s && s.provinceId === provinceId)
        .map((s) => s.id || s._id || s.code)
        .filter(Boolean);
}

// Các trường có unique (email, slug, mã...) phải khác nhau khi nhân bản
function uniquify(Model, doc, tag) {
    Model.schema.eachPath((p, t) => {
        if (p === '_id' || p.includes('.') || !t.options || !t.options.unique) return;
        const v = doc[p];
        if (typeof v !== 'string') return;
        if (/email/i.test(p) && v.includes('@')) {
            const [l, d] = v.split('@');
            doc[p] = `${l}.${tag}@${d}`;
        } else {
            doc[p] = `${v}-${tag}`;
        }
    });
}

// ==========================================
// BƯỚC: XÓA DB + TẠO LẠI INDEX
// ==========================================
async function resetDatabase() {
    const mongoose = require('mongoose');
    await mongoose.connect(URI);
    const dbName = mongoose.connection.name;
    await mongoose.connection.dropDatabase();
    console.log(`🗑️  Đã xóa database "${dbName}"`);

    loadAllModels();
    const conflicts = [];
    for (const name of mongoose.modelNames()) {
        const m = mongoose.model(name);
        await m.createCollection().catch(() => {});
        try {
            await m.createIndexes();
        } catch (err) {
            conflicts.push(name);
        }
    }
    console.log(`🧱 Đã tạo lại ${mongoose.modelNames().length} collection và index`);
    if (conflicts.length) {
        console.log(`   ℹ️  Model khai báo trùng index (không ảnh hưởng, nên dọn sau): ${conflicts.join(', ')}`);
    }
    await mongoose.disconnect();
}

// ==========================================
// BƯỚC: PHỦ ĐỦ TỈNH/THÀNH x DANH MỤC x LOẠI  (lưới an toàn sau khi nạp dữ liệu)
//  - Sản phẩm : tỉnh/thành nằm ở Product.location (enum = utils/provinces.js)
//  - Bài đăng : tỉnh/thành nằm ở Post.provinceId (config/schools.js), lấy theo Product.location
// ==========================================
async function balanceCoverage() {
    const mongoose = require('mongoose');
    await mongoose.connect(URI);
    loadAllModels();

    const User = require('./models/User');
    const Product = require('./models/Product');
    const Post = require('./models/Post');
    const { PROVINCES, SCHOOLS } = require('./config/schools');
    const { provinceIdOfLocation } = require('./utils/locationProvince');
    const { PRODUCT_SUBCATEGORIES, classifyProductSubcategory } = require('./utils/productSubcategories');

    const AREAS = (Product.schema.path('location').enumValues || []).slice();
    if (!AREAS.length) {
        await mongoose.disconnect();
        throw new Error('Product.location không có enum tỉnh/thành (utils/provinces.js)');
    }
    const areaSet = new Set(AREAS);
    const PER_CELL = numOpt('per-cell', 1);
    const POSTS_PER_PROVINCE = numOpt('posts-per-province', 6);
    console.log(`   Tỉnh/thành: ${AREAS.length} | sản phẩm tối thiểu mỗi (tỉnh x loại): ${PER_CELL} | bài đăng tối thiểu mỗi tỉnh: ${POSTS_PER_PROVINCE}`);

    const sellers = (await User.find({}).select('_id role').lean())
        .filter((u) => !/admin|shipper/i.test(String(u.role || '')))
        .map((u) => u._id);
    if (!sellers.length) {
        await mongoose.disconnect();
        throw new Error('Chưa có người dùng nào để làm người bán');
    }

    // ---------- 1. Sửa sản phẩm: location không hợp lệ, thiếu loại (subcategory) ----------
    const all = await Product.find({}).select('_id location category subcategory title description tags').lean();
    const fixOps = [];
    let rr = 0;
    for (const p of all) {
        const set = {};
        if (!areaSet.has(p.location)) { p.location = AREAS[rr++ % AREAS.length]; set.location = p.location; }
        if (!p.subcategory) {
            p.subcategory = classifyProductSubcategory(p);
            set.subcategory = p.subcategory;
        }
        if (Object.keys(set).length) fixOps.push({ updateOne: { filter: { _id: p._id }, update: { $set: set } } });
    }
    for (let i = 0; i < fixOps.length; i += 500) await Product.bulkWrite(fixOps.slice(i, i + 500), { ordered: false });
    if (fixOps.length) console.log(`   🛠️  Đã sửa location/loại cho ${fixOps.length} sản phẩm`);

    // ---------- 2. Bù sản phẩm cho từng ô (tỉnh/thành x danh mục x loại) ----------
    const full = await Product.find({}).lean();
    const templates = new Map(); // "danh mục|loại" -> sản phẩm mẫu còn bán
    for (const p of full) {
        if (p.status !== 'Available' || !p.category || !p.subcategory) continue;
        const k = `${p.category}|${p.subcategory}`;
        if (!templates.has(k)) templates.set(k, []);
        templates.get(k).push(p);
    }
    const noTemplate = [];
    for (const [cat, opts] of Object.entries(PRODUCT_SUBCATEGORIES)) {
        for (const o of opts) if (!templates.has(`${cat}|${o.value}`)) noTemplate.push(`${cat} > ${o.value}`);
    }
    if (noTemplate.length) {
        console.log(`   ⚠️  ${noTemplate.length} loại chưa có sản phẩm mẫu nào nên không thể nhân bản:`);
        noTemplate.forEach((m) => console.log(`       - ${m}`));
        console.log('       -> thêm món cho các loại này trong seed_1000_products.js');
    }

    const cell = new Map();
    for (const p of full) {
        if (areaSet.has(p.location) && p.category && p.subcategory) {
            const k = `${p.location}|${p.category}|${p.subcategory}`;
            cell.set(k, (cell.get(k) || 0) + 1);
        }
    }

    const newProducts = [];
    for (const area of AREAS) {
        for (const [tk, items] of templates) {
            const [cat, sub] = tk.split('|');
            let n = cell.get(`${area}|${cat}|${sub}`) || 0;
            while (n < PER_CELL) {
                const t = pick(items);
                const doc = { ...t };
                delete doc._id;
                delete doc.__v;
                uniquify(Product, doc, Math.random().toString(36).slice(2, 8));
                doc.location = area;
                doc.userId = pick(sellers);
                doc.comments = [];
                doc.reports = [];
                doc.postId = null;
                doc.status = 'Available';
                if (typeof doc.price === 'number' && doc.price > 0) {
                    doc.price = Math.max(5000, Math.round((doc.price * (0.85 + Math.random() * 0.3)) / 5000) * 5000);
                }
                doc.viewCount = Math.floor(Math.random() * 150);
                doc.favoriteCount = Math.floor(Math.random() * 15);
                doc.likeCount = 0;
                doc.shareCount = 0;
                doc.createdAt = randDate(45);
                doc.updatedAt = doc.createdAt;
                newProducts.push(doc);
                n++;
            }
        }
    }
    for (let i = 0; i < newProducts.length; i += 500) await Product.collection.insertMany(newProducts.slice(i, i + 500));
    console.log(newProducts.length
        ? `   📦 Đã thêm ${newProducts.length} sản phẩm để mỗi tỉnh/thành có đủ mọi loại`
        : '   📦 Sản phẩm đã phủ đủ mọi tỉnh/thành, danh mục và loại');

    // ---------- 3. Bài đăng: mỗi tỉnh/thành có ít nhất N bài (tạo từ sản phẩm của tỉnh đó) ----------
    const postCount = new Map();
    for (const row of await Post.aggregate([{ $group: { _id: '$provinceId', n: { $sum: 1 } } }])) postCount.set(row._id, row.n);

    const CAT_EN = {
        'Sách': 'Books', 'Điện tử': 'Electronics', 'Quần áo': 'Clothing', 'Nội thất': 'Furniture',
        'Văn phòng phẩm': 'Stationery', 'Thể thao': 'Sports', 'Khác': 'Other'
    };
    const tagify = (t) => String(t).toLowerCase().replace(/\s+/g, '');
    const money = (n) => Number(n || 0).toLocaleString('vi-VN');

    const unposted = await Product.find({
        postId: null, status: 'Available', 'images.0': { $exists: true }
    }).lean();
    const byProvince = new Map(PROVINCES.map((p) => [p.id, []]));
    for (const p of unposted) {
        const pid = provinceIdOfLocation(p.location);
        if (pid && byProvince.has(pid)) byProvince.get(pid).push(p);
    }

    const newPosts = [];
    const postOps = [];
    const short = [];
    for (const prov of PROVINCES) {
        const need = POSTS_PER_PROVINCE - (postCount.get(prov.id) || 0);
        if (need <= 0) continue;
        const list = byProvince.get(prov.id).sort(() => Math.random() - 0.5).slice(0, need);
        if (list.length < need) short.push(prov.name);
        const schools = SCHOOLS.filter((s) => s.provinceId === prov.id);
        for (const p of list) {
            const school = schools.length ? pick(schools) : null;
            const tags = [...new Set([tagify(p.category), ...(p.tags || []).map(tagify), 'passđồ', 'sinhviên'])].filter(Boolean).slice(0, 5);
            const _id = new mongoose.Types.ObjectId();
            const createdAt = randDate(60);
            newPosts.push({
                _id, userId: p.userId, productId: p._id,
                images: p.images.slice(0, 4), videos: [],
                caption: `Pass lại ${p.title} giá ${money(p.price)}đ. Ai cần ib mình nhé! ${tags.map((t) => `#${t}`).join(' ')}`,
                hashtags: tags, mentions: [],
                location: school ? `${school.name}, ${prov.name}` : prov.name,
                provinceId: prov.id, schoolId: school ? school.id : null,
                price: p.price, category: CAT_EN[p.category] || 'Other', condition: p.condition,
                status: 'available', likes: [], likeCount: 0, commentCount: 0,
                shareCount: Math.floor(Math.random() * 6), viewCount: 20 + Math.floor(Math.random() * 400),
                isApproved: true, reports: [], createdAt, updatedAt: createdAt
            });
            postOps.push({ updateOne: { filter: { _id: p._id }, update: { $set: { postId: _id } } } });
        }
    }
    for (let i = 0; i < newPosts.length; i += 500) await Post.collection.insertMany(newPosts.slice(i, i + 500));
    for (let i = 0; i < postOps.length; i += 500) await Product.bulkWrite(postOps.slice(i, i + 500), { ordered: false });
    console.log(newPosts.length
        ? `   📝 Đã thêm ${newPosts.length} bài đăng để mỗi tỉnh/thành có ít nhất ${POSTS_PER_PROVINCE} bài`
        : '   📝 Bài đăng đã phủ đủ mọi tỉnh/thành');
    if (short.length) console.log(`   ⚠️  Tỉnh chưa đủ sản phẩm để tạo đủ bài đăng: ${short.join(', ')}`);

    await mongoose.disconnect();
}

// ==========================================
// BƯỚC: KIỂM TRA TÍNH NHẤT QUÁN
// ==========================================
async function verifyData() {
    const mongoose = require('mongoose');
    await mongoose.connect(URI);
    const User = require('./models/User');
    const Product = require('./models/Product');
    const Order = require('./models/Order');
    const Payment = require('./models/Payment');
    let Post = null;
    try { Post = require('./models/Post'); } catch (_) { /* không có model Post */ }

    const errors = [];
    const warns = [];
    const ok = (msg) => console.log(`   ✅ ${msg}`);
    const bad = (msg) => { errors.push(msg); console.log(`   ❌ ${msg}`); };
    const warn = (msg) => { warns.push(msg); console.log(`   ⚠️  ${msg}`); };

    const users = await User.find({}).select('_id provinceId').lean();
    const products = await Product.find({}).lean();
    const orders = await Order.find({}).select('_id productId buyerId sellerId finalPrice status').lean();
    const payments = await Payment.find({}).select('_id orderId amount status').lean();

    const userIds = new Set(users.map((u) => String(u._id)));
    const productMap = new Map(products.map((p) => [String(p._id), p]));
    const orderMap = new Map(orders.map((o) => [String(o._id), o]));

    console.log(`   Người dùng: ${users.length} | Sản phẩm: ${products.length} | Đơn hàng: ${orders.length} | Thanh toán: ${payments.length}`);

    if (users.length === 0) bad('Không có người dùng nào');
    if (products.length === 0) bad('Không có sản phẩm nào');

    // --- Sản phẩm ---
    const noSeller = products.filter((p) => !userIds.has(String(p.userId)));
    noSeller.length ? bad(`${noSeller.length} sản phẩm có người bán không tồn tại`) : ok('Mọi sản phẩm đều có người bán hợp lệ');

    const noImage = products.filter((p) => !p.images || p.images.length === 0);
    noImage.length ? bad(`${noImage.length} sản phẩm không có ảnh`) : ok('Mọi sản phẩm đều có ảnh');

    // --- File ảnh local ---
    const localPaths = new Set();
    let external = 0;
    for (const p of products) {
        for (const img of p.images || []) {
            let pathname = null;
            if (img.startsWith('/uploads/')) pathname = img;
            else if (/^https?:\/\//i.test(img)) {
                try {
                    const u = new URL(img);
                    if (u.pathname.startsWith('/uploads/')) pathname = u.pathname;
                    else external++;
                } catch (_) { external++; }
            }
            if (pathname) localPaths.add(decodeURIComponent(pathname));
        }
    }
    const missingFiles = [...localPaths].filter((p) => !fs.existsSync(path.join(__dirname, p)));
    missingFiles.length
        ? bad(`${missingFiles.length} file ảnh local không tồn tại trên đĩa (vd: ${missingFiles[0]})`)
        : ok(`${localPaths.size} file ảnh local đều tồn tại trên đĩa`);
    if (external > 0) warn(`${external} ảnh dùng link ngoài (có thể hết hạn), nên tải về local`);

    // --- Đơn hàng ---
    const oNoProduct = orders.filter((o) => !productMap.has(String(o.productId)));
    oNoProduct.length ? bad(`${oNoProduct.length} đơn hàng trỏ tới sản phẩm không tồn tại`) : ok('Mọi đơn hàng đều có sản phẩm hợp lệ');

    const oNoUser = orders.filter((o) => !userIds.has(String(o.buyerId)) || !userIds.has(String(o.sellerId)));
    oNoUser.length ? bad(`${oNoUser.length} đơn hàng có người mua/bán không tồn tại`) : ok('Mọi đơn hàng đều có người mua và người bán hợp lệ');

    const oMismatch = orders.filter((o) => {
        const p = productMap.get(String(o.productId));
        return p && String(p.userId) !== String(o.sellerId);
    });
    oMismatch.length
        ? warn(`${oMismatch.length} đơn hàng có người bán khác chủ sản phẩm`)
        : ok('Người bán của đơn hàng luôn trùng chủ sản phẩm');

    // --- Thanh toán ---
    const pNoOrder = payments.filter((p) => !orderMap.has(String(p.orderId)));
    pNoOrder.length ? bad(`${pNoOrder.length} thanh toán trỏ tới đơn hàng không tồn tại`) : ok('Mọi thanh toán đều có đơn hàng hợp lệ');

    const amountMismatch = payments.filter((p) => {
        const o = orderMap.get(String(p.orderId));
        return o && Math.round(o.finalPrice) !== Math.round(p.amount);
    });
    amountMismatch.length
        ? warn(`${amountMismatch.length} thanh toán có số tiền khác giá đơn hàng (có thể do mã giảm giá)`)
        : ok('Số tiền thanh toán khớp giá đơn hàng');

    // --- Sản phẩm đã bán phải có đơn ---
    const orderedProducts = new Set(orders.map((o) => String(o.productId)));
    const soldNoOrder = products.filter((p) => p.status === 'Sold' && !orderedProducts.has(String(p._id)));
    soldNoOrder.length
        ? warn(`${soldNoOrder.length} sản phẩm "Sold" không có đơn hàng nào`)
        : ok('Mọi sản phẩm đã bán đều có đơn hàng');

    // --- Phủ tỉnh/thành, danh mục và loại (sản phẩm): tỉnh nằm ở Product.location ---
    const locEnum = (Product.schema.path('location') && Product.schema.path('location').enumValues) || [];
    if (locEnum.length) {
        const locSet = new Set(locEnum);
        const badLoc = products.filter((p) => !locSet.has(p.location));
        badLoc.length
            ? bad(`${badLoc.length} sản phẩm có location không hợp lệ`)
            : ok('Mọi sản phẩm đều có tỉnh/thành hợp lệ');

        const perLoc = new Map();
        products.forEach((p) => perLoc.set(p.location, (perLoc.get(p.location) || 0) + 1));
        const emptyLoc = locEnum.filter((l) => !perLoc.get(l));
        emptyLoc.length
            ? bad(`${emptyLoc.length} tỉnh/thành chưa có sản phẩm nào (vd: ${emptyLoc.slice(0, 3).join(', ')})`)
            : ok(`Sản phẩm phủ đủ ${locEnum.length}/${locEnum.length} tỉnh/thành`);

        let subs = null;
        try { subs = require('./utils/productSubcategories').PRODUCT_SUBCATEGORIES; } catch (_) { /* không có */ }
        const enumCats = Product.schema.path('category').enumValues || [];
        const cats = new Set(products.map((p) => p.category).filter(Boolean));
        const emptyCats = enumCats.filter((c) => !cats.has(c));
        emptyCats.length ? warn(`Danh mục chưa có sản phẩm nào: ${emptyCats.join(', ')}`) : ok(`Mọi danh mục (${enumCats.length}) đều có sản phẩm`);

        if (subs) {
            const noSub = products.filter((p) => !p.subcategory);
            noSub.length ? warn(`${noSub.length} sản phẩm chưa có loại (subcategory)`) : ok('Mọi sản phẩm đều có loại (subcategory)');

            const bySub = new Map();
            products.forEach((p) => {
                const k = `${p.category}|${p.subcategory}`;
                bySub.set(k, (bySub.get(k) || 0) + 1);
            });
            const emptySubs = [];
            let totalSubs = 0;
            for (const [cat, opts] of Object.entries(subs)) {
                for (const o of opts) { totalSubs++; if (!bySub.get(`${cat}|${o.value}`)) emptySubs.push(`${cat} > ${o.value}`); }
            }
            emptySubs.length
                ? warn(`${emptySubs.length}/${totalSubs} loại chưa có sản phẩm nào (vd: ${emptySubs.slice(0, 3).join('; ')})`)
                : ok(`Mọi loại (${totalSubs}) đều có sản phẩm`);

            const cell = new Set(products.map((p) => `${p.location}|${p.category}|${p.subcategory}`));
            let holes = 0;
            for (const l of locEnum) for (const k of bySub.keys()) if (!cell.has(`${l}|${k.replace('|', '|')}`)) holes++;
            holes
                ? warn(`${holes} ô (tỉnh/thành x danh mục x loại) chưa có sản phẩm (chạy node seed_all.js --from=coverage)`)
                : ok('Mọi loại đều có sản phẩm ở mọi tỉnh/thành');
        }
    } else {
        warn('Product.location không có enum nên bỏ qua kiểm tra phủ tỉnh/thành của sản phẩm');
    }

    // --- Bài đăng mạng xã hội theo tỉnh/thành (config/schools.js) ---
    const areas = loadAreas();
    if (areas && Array.isArray(areas.PROVINCE_IDS) && Post) {
        const provinceSet = new Set(areas.PROVINCE_IDS);
        const schoolSet = new Set(areas.SCHOOL_IDS || []);
        const posts = await Post.find({}).select('provinceId schoolId').lean();
        const noProvince = posts.filter((p) => !p.provinceId || !provinceSet.has(p.provinceId));
        const badSchool = posts.filter((p) => p.schoolId && !schoolSet.has(p.schoolId));
        if (posts.length === 0) warn('Chưa có bài đăng mạng xã hội nào');
        else if (noProvince.length) warn(`${noProvince.length}/${posts.length} bài đăng chưa có tỉnh/thành hợp lệ (chạy node scripts/assignSchools.js)`);
        else ok(`Mọi bài đăng (${posts.length}) đều có tỉnh/thành hợp lệ`);
        if (badSchool.length) warn(`${badSchool.length} bài đăng có mã trường không tồn tại`);
        const perProv = new Map();
        posts.forEach((p) => perProv.set(p.provinceId, (perProv.get(p.provinceId) || 0) + 1));
        const noPost = areas.PROVINCES.filter((p) => !perProv.get(p.id)).map((p) => p.name);
        noPost.length
            ? bad(`${noPost.length} tỉnh/thành chưa có bài đăng nào (vd: ${noPost.slice(0, 3).join(', ')})`)
            : ok(`Bài đăng phủ đủ ${areas.PROVINCES.length}/${areas.PROVINCES.length} tỉnh/thành (ít nhất ${Math.min(...areas.PROVINCES.map((p) => perProv.get(p.id) || 0))} bài mỗi tỉnh)`);
    } else if (Post) {
        warn('Không có config/schools.js nên bỏ qua kiểm tra bài đăng theo tỉnh');
    }

    // --- Doanh thu ---
    const confirmed = payments.filter((p) => p.status === 'confirmed');
    const gmv = confirmed.reduce((s, p) => s + (p.amount || 0), 0);
    console.log(`   💰 ${confirmed.length} giao dịch đã xác nhận, tổng giá trị ${vnd(gmv)}, doanh thu sàn 5% ≈ ${vnd(gmv * 0.05)}`);
    if (confirmed.length === 0) warn('Chưa có giao dịch đã xác nhận nên trang doanh thu sẽ trống');

    await mongoose.disconnect();

    if (errors.length) {
        throw new Error(`Phát hiện ${errors.length} lỗi dữ liệu không đồng bộ (xem các dòng ❌ ở trên)`);
    }
    if (warns.length) console.log(`   (có ${warns.length} cảnh báo, không ảnh hưởng hoạt động)`);
}

// ==========================================
// CHẠY 1 BƯỚC
// ==========================================
function runScript(step) {
    const file = path.join(__dirname, step.script);
    if (!fs.existsSync(file)) {
        console.log(`   ⚠️  Không tìm thấy ${step.script}, bỏ qua bước này.`);
        return true;
    }
    const res = spawnSync(process.execPath, [file, ...(step.args || [])], {
        cwd: __dirname,
        stdio: 'inherit',
        env: { ...process.env, ...(step.env || {}) }
    });
    return res.status === 0;
}

function printAccounts() {
    console.log('\n🔑 TÀI KHOẢN ĐĂNG NHẬP');
    console.log('   Admin        : admin@nlu.edu.vn        / admin123456');
    console.log('   Người dùng   : 23120001@nlu.edu.vn ... 23120020@nlu.edu.vn / 123456');
    console.log('   Shipper      : shipper1@st.hcmuaf.edu.vn ... shipper5@... / 123456');
    console.log('   Demo         : seller_test@nlu.edu.vn, buyer_test@nlu.edu.vn, admin_test@nlu.edu.vn / 123456');
    console.log('\n👉 Database đã được tạo lại nên hãy ĐĂNG XUẤT rồi đăng nhập lại trên trình duyệt');
    console.log('   (phiên đăng nhập cũ trỏ tới user đã bị xóa).');
}

// ==========================================
// MAIN
// ==========================================
(async () => {
    if (hasFlag('list')) {
        STEPS.forEach((s, i) => console.log(`${String(i + 1).padStart(2)}. ${s.id.padEnd(9)} ${s.title}`));
        return;
    }

    const only = hasFlag('verify') ? ['verify'] : [];
    const from = getOpt('from');
    const skip = new Set(csv(getOpt('skip')));

    if (from && !STEPS.some((s) => s.id === from)) {
        console.error(`❌ Không có bước "${from}". Dùng --list để xem các bước.`);
        process.exit(1);
    }

    let plan = STEPS.filter((s) => !skip.has(s.id));
    if (only.length) plan = plan.filter((s) => only.includes(s.id));
    if (from) {
        const idx = STEPS.findIndex((s) => s.id === from);
        plan = plan.filter((s) => STEPS.indexOf(s) >= idx);
    }

    const willReset = plan.some((s) => s.id === 'reset');
    console.log('==============================================');
    console.log('  NOLA2HAND - NẠP LẠI DỮ LIỆU DEMO');
    console.log('==============================================');
    console.log(`Database: ${safeUri}`);

    if (willReset && !hasFlag('yes')) {
        if (!process.stdin.isTTY) {
            console.error('❌ Không thể hỏi xác nhận (không phải terminal). Thêm --yes để chạy tự động.');
            process.exit(1);
        }
        console.log('\n⚠️  CẢNH BÁO: sẽ XÓA SẠCH toàn bộ dữ liệu trong database này rồi tạo lại dữ liệu demo.');
        let answer;
        if (isLocalUri) {
            answer = (await ask('Gõ "yes" để tiếp tục: ')).toLowerCase();
            if (answer !== 'yes') { console.log('Đã hủy, không có gì bị thay đổi.'); return; }
        } else {
            const dbName = (URI.split('/').pop() || '').split('?')[0];
            console.log('   Đây KHÔNG phải MongoDB trên máy bạn (localhost).');
            answer = await ask(`Gõ đúng tên database "${dbName}" để xác nhận: `);
            if (answer !== dbName) { console.log('Đã hủy, không có gì bị thay đổi.'); return; }
        }
    }

    const started = Date.now();
    for (let i = 0; i < plan.length; i++) {
        const step = plan[i];
        console.log(`\n[${i + 1}/${plan.length}] ${step.title}`);
        console.log('----------------------------------------------');
        const t0 = Date.now();
        let ok = true;
        try {
            if (step.fn) await step.fn();
            else ok = runScript(step);
        } catch (err) {
            console.error(`\n❌ ${err.message}`);
            ok = false;
        }
        if (!ok) {
            console.error(`\n💥 Bước "${step.id}" bị lỗi, đã dừng.`);
            if (step.id !== 'reset' && step.id !== 'verify') {
                console.error(`   Sửa lỗi rồi chạy tiếp (không xóa lại DB):  node seed_all.js --from=${step.id}`);
            }
            process.exit(1);
        }
        console.log(`   ⏱️  ${fmtMs(Date.now() - t0)}`);
    }

    console.log('\n==============================================');
    console.log(`✨ HOÀN TẤT sau ${fmtMs(Date.now() - started)}`);
    console.log('==============================================');
    if (willReset) printAccounts();
    process.exit(0);
})().catch((err) => {
    console.error('❌ Lỗi không mong muốn:', err);
    process.exit(1);
});