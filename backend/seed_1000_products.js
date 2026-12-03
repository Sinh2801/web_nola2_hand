/**
 * SEEDER SẢN PHẨM ĐỒ 2HAND (NOLA2HAND) - phủ đủ mọi tỉnh/thành x danh mục
 *
 * Cách hoạt động:
 *  - Mỗi món có từ khóa tìm ảnh + danh sách tag BẮT BUỘC / LOẠI TRỪ.
 *  - Ảnh lấy từ Pixabay, chỉ giữ ảnh có tag khớp món đó, bỏ ảnh có người / ảnh lạc đề.
 *  - Mỗi sản phẩm chỉ dùng ảnh của đúng món nó mô tả, và luôn có 3-4 ảnh khác nhau.
 *  - Mô tả và tình trạng (condition) khớp nhau, giá theo từng món.
 *  - Phủ ĐỦ mọi loại (subcategory) trong utils/productSubcategories.js: mỗi (tỉnh/thành x loại) có ít nhất
 *    SEED_PER_SUB sản phẩm (mặc định 1), tổng số sản phẩm = max(1000, số tỉnh x số loại x SEED_PER_SUB).
 *  - Trường "location" lấy theo enum THẬT trong models/Product.js, không còn cứng 'Campus'.
 *
 * Cần trong .env:
 *   MONGODB_URI=mongodb://localhost:27017/nola2hand
 *   PIXABAY_API_KEY=key_cua_ban
 *   DOWNLOAD_IMAGES=false     (true = tải ảnh về uploads/seed)
 *   IMAGE_BASE_URL=           (tùy chọn, ví dụ http://localhost:5000 khi DOWNLOAD_IMAGES=true)
 *   SEED_PER_SUB=1            (tùy chọn)
 *
 * Yêu cầu Node >= 18.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

dotenv.config({ path: path.join(__dirname, '.env') });

const Product = require('./models/Product');
const User = require('./models/User');
const { PRODUCT_SUBCATEGORIES, classifyProductSubcategory } = require('./utils/productSubcategories');

let areas = null;
try { areas = require('./config/schools'); } catch (_) { /* chưa có config/schools.js */ }

// ==========================================
// CẤU HÌNH
// ==========================================
const PIXABAY_KEY = process.env.PIXABAY_API_KEY || '';
const DOWNLOAD_IMAGES = String(process.env.DOWNLOAD_IMAGES).toLowerCase() === 'true';
const IMAGE_BASE_URL = (process.env.IMAGE_BASE_URL || '').replace(/\/$/, '');
const MIN_TOTAL_PRODUCTS = 1000;
const PER_SUB = Math.max(1, Number(process.env.SEED_PER_SUB) || 1); // mỗi (tỉnh/thành x loại) có ít nhất ngần này sản phẩm
const POOL_SIZE = DOWNLOAD_IMAGES ? 12 : 25; // số ảnh tối đa giữ lại cho mỗi món
const MIN_IMAGES = 3; // mỗi sản phẩm có tối thiểu 3 ảnh
const MAX_IMAGES = 4; // và tối đa 4 ảnh
const MIN_POOL_WARN = 8; // cảnh báo nếu một món có ít hơn số ảnh này
const CACHE_FILE = path.join(__dirname, '.pixabay-cache.json');
const CACHE_TTL = 24 * 60 * 60 * 1000; // Pixabay yêu cầu cache 24h
const UPLOAD_DIR = path.join(__dirname, 'uploads', 'seed');
// Thư viện ảnh đã tải: lưu tên file cho từng món, các lần chạy sau dùng lại, KHÔNG cần mạng / API key
const LIBRARY_FILE = path.join(UPLOAD_DIR, 'library.json');

// Ảnh có các tag này bị loại (muốn ảnh đồ vật, không phải ảnh người mẫu)
const PEOPLE_WORDS = [
    'woman', 'women', 'man', 'men', 'girl', 'boy', 'people', 'person', 'model',
    'portrait', 'child', 'children', 'kid', 'kids', 'baby', 'couple', 'family',
    'student', 'students', 'player', 'players', 'athlete', 'fashion', 'adult'
];

// ==========================================
// DANH MỤC MÓN HÀNG
//  query   : từ khóa tìm ảnh (tiếng Anh)
//  must    : ảnh phải có ít nhất 1 tag trong danh sách này
//  exclude : ảnh có tag trong danh sách này sẽ bị loại
//  price   : [min, max] đơn vị nghìn đồng
// ==========================================
const categoryData = {
    "Sách": [
        {
            name: "Giáo trình đại học", tag: "giáo trình", query: "textbook", price: [10, 60],
            must: ['textbook', 'book', 'books', 'library', 'study', 'education', 'school'],
            exclude: ['ebook', 'tablet', 'kindle', 'phone', 'cartoon', 'vector'],
            details: [
                "Đủ các chương, có ghi chú bút chì ở một số trang, rất tiện để ôn thi.",
                "Phù hợp bạn đang học các môn đại cương, giáo trình dùng lại được."
            ]
        },
        {
            name: "Từ điển và sách học tiếng Anh", tag: "sách tiếng anh", query: "dictionary", price: [15, 80],
            must: ['dictionary', 'book', 'books', 'english', 'language', 'learning'],
            exclude: ['ebook', 'tablet', 'kindle', 'phone', 'online'],
            details: [
                "Sách đầy đủ từ vựng và ngữ pháp, hợp luyện thi chứng chỉ hoặc học thêm.",
                "Nội dung dễ hiểu, hợp cho bạn tự học tiếng Anh tại nhà."
            ]
        },
        {
            name: "Combo sách đọc thêm", tag: "sách đọc", query: "books stack", price: [10, 50],
            must: ['book', 'books', 'novel', 'reading', 'library', 'literature'],
            exclude: ['ebook', 'tablet', 'kindle', 'phone', 'cartoon', 'vector'],
            details: [
                "Combo nhiều đầu sách đọc giải trí và phát triển bản thân, bán chung cho đỡ lẻ tẻ.",
                "Sách nằm trong tủ lâu, đọc xong không có chỗ để nên pass lại."
            ]
        }
    ],
    "Điện tử": [
        {
            name: "Laptop văn phòng", tag: "laptop", query: "laptop", price: [2500, 8000],
            must: ['laptop', 'notebook', 'computer'],
            exclude: ['tablet', 'phone', 'smartphone', 'ipad', 'vector'],
            details: [
                "Máy chạy ổn cho học online, Word, Excel và lập trình cơ bản.",
                "Máy dùng tốt cho sinh viên làm bài tập, xem phim, đã cài sẵn phần mềm cần thiết."
            ]
        },
        {
            name: "Chuột máy tính", tag: "chuột", query: "computer mouse", price: [30, 250],
            must: ['mouse', 'computer'],
            exclude: ['animal', 'rat', 'rodent', 'hamster', 'cat', 'pet', 'cheese', 'cute'],
            details: [
                "Chuột dùng cho laptop và PC đều được, cắm là chạy.",
                "Bấm êm, di chuyển mượt, hợp để học tập và làm việc văn phòng."
            ]
        },
        {
            name: "Bàn phím cơ", tag: "bàn phím", query: "mechanical keyboard", price: [150, 900],
            must: ['keyboard', 'keys', 'typing'],
            exclude: ['piano', 'music', 'synthesizer', 'musical'],
            details: [
                "Bàn phím cơ gõ sướng tay, phím đầy đủ, hợp cho lập trình và chơi game.",
                "Bàn phím gõ êm, các phím đều nhạy, dùng cổng kết nối thông dụng."
            ]
        },
        {
            name: "Cáp sạc điện thoại", tag: "cáp sạc", query: "charging cable", price: [20, 120],
            must: ['cable', 'cables', 'charger', 'usb', 'charging'],
            exclude: ['car', 'vehicle', 'ev', 'station', 'electric', 'tesla'],
            details: [
                "Cáp sạc dài, sạc nhanh ổn định, bán theo bộ cho tiện.",
                "Dọn phòng dư mấy sợi cáp còn dùng tốt, bán rẻ cho bạn nào cần."
            ]
        },
        {
            name: "Tai nghe", tag: "tai nghe", query: "headphones", price: [80, 600],
            must: ['headphone', 'headphones', 'headset', 'earphones', 'earbuds'],
            exclude: ['dj', 'studio', 'recording'],
            details: [
                "Tai nghe âm thanh rõ, đeo thoải mái, hợp nghe nhạc và học online.",
                "Có mic đàm thoại, dùng được cho cả điện thoại và laptop."
            ]
        },
        {
            name: "Loa bluetooth", tag: "loa", query: "bluetooth speaker", price: [100, 700],
            alt: ['wireless speaker', 'speaker'],
            must: ['speaker', 'speakers', 'bluetooth'],
            exclude: ['concert', 'party', 'dj', 'stage', 'festival'],
            details: [
                "Loa kết nối bluetooth dễ dàng, âm to rõ, hợp nghe nhạc trong phòng trọ.",
                "Loa nhỏ gọn mang theo được, pin dùng được vài giờ."
            ]
        },
        {
            name: "Sạc dự phòng", tag: "sạc dự phòng", query: "power bank", price: [100, 400],
            alt: ['portable charger', 'battery pack'],
            must: ['power bank', 'powerbank', 'charger', 'battery'],
            exclude: ['car', 'solar', 'plant', 'wind', 'nuclear'],
            details: [
                "Sạc dự phòng dung lượng lớn, sạc được nhiều lần cho điện thoại.",
                "Nhỏ gọn bỏ vừa balo, có cổng ra USB cho nhiều thiết bị."
            ]
        }
    ],
    "Quần áo": [
        {
            name: "Áo khoác", tag: "áo khoác", query: "jacket", price: [50, 300],
            alt: ['coat', 'windbreaker jacket', 'outerwear'],
            allowPeople: true,
            must: ['jacket', 'coat', 'windbreaker', 'clothing', 'clothes'],
            exclude: ['leather', 'fur', 'wedding', 'suit'],
            details: [
                "Áo khoác mặc đi học đi làm đều ổn, giữ ấm và chắn gió tốt.",
                "Form áo rộng thoải mái, dễ phối đồ."
            ]
        },
        {
            name: "Giày sneaker", tag: "giày", query: "sneakers", price: [100, 600],
            must: ['sneaker', 'sneakers', 'shoe', 'shoes', 'footwear'],
            exclude: ['heels', 'boots', 'sandals'],
            details: [
                "Giày đi êm chân, hợp đi học và đi chơi, đế còn bám tốt.",
                "Giày dễ phối đồ, đã vệ sinh sạch sẽ trước khi bán."
            ]
        },
        {
            name: "Balo", tag: "balo", query: "backpack", price: [60, 300],
            alt: ['school bag', 'rucksack', 'bag'],
            allowPeople: true,
            must: ['backpack', 'rucksack', 'bag', 'bags'],
            exclude: ['travel', 'hiking', 'mountain', 'tourist'],
            details: [
                "Balo nhiều ngăn, bỏ vừa laptop và sách vở, dây đeo chắc chắn.",
                "Balo đi học tiện dụng, khóa kéo còn chạy trơn tru."
            ]
        },
        {
            name: "Áo hoodie", tag: "hoodie", query: "hoodie", price: [50, 250],
            alt: ['sweatshirt', 'hooded sweatshirt', 'sweater'],
            allowPeople: true,
            must: ['hoodie', 'sweatshirt', 'sweater', 'clothing', 'clothes'],
            exclude: ['hacker', 'crime', 'anonymous'],
            details: [
                "Áo hoodie nỉ dày, mặc ấm, hợp đi học và đi chơi.",
                "Chất vải mềm, không xù lông, form rộng dễ mặc."
            ]
        },
        {
            name: "Quần jean", tag: "quần jean", query: "jeans", price: [60, 250],
            alt: ['denim', 'blue jeans', 'pants'],
            allowPeople: true,
            must: ['jeans', 'denim', 'pants', 'trousers', 'clothing'],
            exclude: ['sewing', 'factory', 'fabric'],
            details: [
                "Quần jean form đẹp, chất vải dày dặn, dễ phối với áo thun áo sơ mi.",
                "Quần mặc thoải mái, đường may còn chắc."
            ]
        }
    ],
    "Nội thất": [
        {
            name: "Bàn học gỗ", tag: "bàn học", query: "wooden table", price: [150, 800],
            must: ['table', 'desk'],
            exclude: ['food', 'restaurant', 'dinner', 'plate', 'laptop', 'computer', 'dining', 'wedding'],
            details: [
                "Bàn chắc chắn, mặt rộng, hợp học bài và làm việc trong phòng trọ.",
                "Bàn gỗ dễ lau chùi, kê vừa góc phòng nhỏ."
            ]
        },
        {
            name: "Đèn bàn học", tag: "đèn bàn", query: "desk lamp", price: [50, 300],
            must: ['lamp', 'lamps', 'light'],
            exclude: ['street', 'stage', 'christmas', 'festival', 'neon'],
            details: [
                "Đèn sáng đều, đỡ mỏi mắt khi học khuya, có thể chỉnh hướng sáng.",
                "Đèn nhỏ gọn, kẹp hoặc đặt bàn đều được."
            ]
        },
        {
            name: "Ghế xoay văn phòng", tag: "ghế", query: "office chair", price: [100, 600],
            must: ['chair', 'chairs'],
            exclude: ['dining', 'garden', 'beach', 'wedding', 'gaming'],
            details: [
                "Ghế xoay êm, nâng hạ được độ cao, ngồi học cả ngày không đau lưng.",
                "Ghế có bánh xe lăn mượt, hợp kê bàn học."
            ]
        },
        {
            name: "Kệ sách", tag: "kệ sách", query: "bookshelf", price: [150, 900],
            must: ['shelf', 'shelves', 'bookcase', 'bookshelf'],
            exclude: ['supermarket', 'store', 'shop', 'warehouse'],
            details: [
                "Kệ nhiều tầng, để được nhiều sách vở và đồ dùng cá nhân.",
                "Kệ chắc chắn, dễ tháo lắp khi chuyển trọ."
            ]
        },
        {
            name: "Quạt để bàn", tag: "quạt", query: "desk fan", price: [50, 250],
            alt: ['electric fan', 'table fan', 'fan'],
            must: ['fan', 'ventilator'],
            exclude: ['football', 'crowd', 'concert', 'fans', 'audience', 'sport', 'stadium', 'cooling'],
            details: [
                "Quạt chạy êm, gió mát, hợp để bàn học trong phòng trọ mùa nóng.",
                "Quạt nhỏ gọn, nhiều tốc độ gió."
            ]
        }
    ],
    "Văn phòng phẩm": [
        {
            name: "Sổ tay ghi chép", tag: "sổ tay", query: "notebook", price: [5, 50],
            must: ['notebook', 'notepad', 'diary', 'journal', 'paper'],
            exclude: ['laptop', 'computer', 'macbook', 'keyboard', 'tablet', 'phone'],
            details: [
                "Sổ còn nhiều trang trắng, giấy dày không lem mực.",
                "Sổ ghi chép bìa cứng, hợp ghi bài trên lớp và lên kế hoạch."
            ]
        },
        {
            name: "Bộ bút viết", tag: "bút", query: "pens", price: [5, 40],
            must: ['pen', 'pens', 'pencil', 'pencils', 'ballpoint', 'marker', 'markers', 'stationery'],
            exclude: ['sword', 'tattoo', 'animal'],
            details: [
                "Bộ bút còn dùng tốt, mực ra đều, nhiều màu để ghi chú.",
                "Bút viết êm tay, hợp ghi bài và đánh dấu tài liệu."
            ]
        },
        {
            name: "Máy tính cầm tay", tag: "máy tính", query: "calculator", price: [30, 250],
            alt: ['calculators', 'math calculator'],
            must: ['calculator', 'calculators'],
            exclude: ['finance', 'tax', 'bank'],
            details: [
                "Máy tính cầm tay bấm nhạy, đủ chức năng cho các môn tính toán.",
                "Màn hình hiển thị rõ, hợp mang đi thi."
            ]
        }
    ],
    "Thể thao": [
        {
            name: "Vợt cầu lông", tag: "vợt cầu lông", query: "badminton racket", price: [50, 500],
            alt: ['badminton', 'racket'],
            must: ['badminton', 'racket', 'racquet', 'shuttlecock'],
            exclude: ['tennis', 'squash', 'ping', 'table'],
            details: [
                "Vợt nhẹ tay, cân bằng tốt, hợp chơi phong trào cuối tuần.",
                "Vợt đã quấn cán sạch sẽ, dây còn căng."
            ]
        },
        {
            name: "Quả bóng đá", tag: "bóng đá", query: "soccer ball", price: [50, 250],
            must: ['ball', 'soccer', 'football'],
            exclude: ['american', 'rugby', 'stadium', 'match', 'goal', 'basketball', 'volleyball'],
            details: [
                "Bóng còn căng hơi tốt, đá sân cỏ nhân tạo ổn.",
                "Bóng size chuẩn, hợp đá phong trào với bạn bè."
            ]
        },
        {
            name: "Dây nhảy thể dục", tag: "dây nhảy", query: "jump rope", price: [20, 100],
            alt: ['skipping rope', 'rope'],
            must: ['rope', 'skipping', 'jump'],
            exclude: ['climbing', 'tug', 'bridge', 'ship', 'boat'],
            details: [
                "Dây nhảy tập cardio, chỉnh được độ dài, tay cầm chắc.",
                "Dây nhảy gọn nhẹ, mang theo tập ở đâu cũng được."
            ]
        },
        {
            name: "Tạ tay", tag: "tạ tay", query: "dumbbell", price: [50, 400],
            alt: ['weights', 'dumbbells'],
            must: ['dumbbell', 'dumbbells', 'weight', 'weights', 'barbell'],
            exclude: ['bodybuilder', 'muscle', 'gym'],
            details: [
                "Tạ tay tập tại nhà tiện lợi, bề mặt chống trơn.",
                "Tạ đủ cân nặng cho người mới tập, bán theo cặp."
            ]
        },
        {
            name: "Thảm tập yoga", tag: "thảm yoga", query: "yoga mat", price: [60, 300],
            alt: ['exercise mat', 'yoga', 'fitness mat'],
            must: ['yoga', 'mat', 'mats'],
            exclude: ['meditation', 'pose', 'doormat', 'carpet'],
            details: [
                "Thảm dày, chống trơn trượt, hợp tập yoga và gym tại nhà.",
                "Thảm dễ cuộn gọn, có dây đeo kèm theo."
            ]
        },
        {
            name: "Quả bóng rổ", tag: "bóng rổ", query: "basketball", price: [80, 400],
            must: ['basketball', 'ball'],
            exclude: ['nba', 'stadium', 'game', 'soccer', 'football', 'volleyball'],
            details: [
                "Bóng rổ độ nảy tốt, bề mặt còn nhám, ném bắt dễ.",
                "Bóng size chuẩn, chơi sân trong lẫn ngoài trời đều được."
            ]
        }
    ],
    "Khác": [
        {
            name: "Ấm đun nước siêu tốc", tag: "ấm đun nước", query: "electric kettle", price: [50, 250],
            alt: ['kettle'],
            must: ['kettle', 'kettles'],
            exclude: ['tea', 'teapot', 'camping', 'fire', 'campfire'],
            details: [
                "Ấm đun sôi nhanh, tự ngắt khi sôi, tiện nấu mì và pha trà trong phòng trọ.",
                "Ấm dung tích vừa phải, dây điện còn tốt, đã vệ sinh sạch."
            ]
        },
        {
            name: "Bình nước giữ nhiệt", tag: "bình nước", query: "water bottle", price: [30, 200],
            alt: ['thermos', 'drinking bottle'],
            must: ['bottle', 'bottles', 'thermos', 'flask'],
            exclude: ['wine', 'beer', 'plastic waste', 'pollution', 'baby'],
            details: [
                "Bình giữ nhiệt tốt, nắp kín không rò nước, mang đi học tiện.",
                "Bình dung tích lớn, bỏ vừa ngăn bên balo."
            ]
        },
        {
            name: "Hộp cơm văn phòng", tag: "hộp cơm", query: "lunch box", price: [20, 150],
            alt: ['food container', 'bento box'],
            must: ['lunch', 'lunchbox', 'container', 'bento', 'box'],
            exclude: ['gift', 'jewelry', 'toolbox', 'tools'],
            details: [
                "Hộp cơm nhiều ngăn, nắp kín, hâm được trong lò vi sóng.",
                "Hộp nhẹ, dễ vệ sinh, hợp mang cơm đi học."
            ]
        }
    ]
};

// ==========================================
// BỔ SUNG MÓN CHO ĐỦ MỌI LOẠI (subcategory) mà giao diện đang có
//  sub = vị trí của loại trong PRODUCT_SUBCATEGORIES[danh mục] (utils/productSubcategories.js)
// ==========================================
const mk = (name, tag, query, price, sub, must, exclude, details, extra = {}) =>
    ({ name, tag, query, price, sub, must, exclude, details, ...extra });

const EXTRA_ITEMS = {
    "Điện tử": [
        mk("Điện thoại smartphone cũ", "điện thoại", "smartphone", [800, 6000], 0, ['smartphone', 'phone', 'mobile', 'cellphone'], ['tablet', 'ipad', 'vector', 'illustration'],
            ["Máy chạy mượt, pin còn dùng được cả ngày, màn hình không bị nứt.", "Đã khôi phục cài đặt gốc, đủ sạc và hộp, hợp làm máy phụ hoặc cho sinh viên."], { alt: ['mobile phone'] }),
        mk("Máy tính bảng", "máy tính bảng", "tablet computer", [1000, 7000], 1, ['tablet', 'ipad'], ['pill', 'medicine', 'vector'],
            ["Màn hình sáng đẹp, xem phim và đọc tài liệu rất tiện.", "Pin trâu, hợp ghi chú bài giảng và học online."], { alt: ['ipad', 'tablet'] }),
        mk("Máy tính để bàn (PC)", "máy tính để bàn", "desktop computer", [1500, 8000], 3, ['desktop', 'computer', 'pc'], ['laptop', 'vector', 'server', 'data center'],
            ["Cấu hình đủ học tập và làm đồ họa nhẹ, chạy ổn định.", "Bán cả case, sẵn sàng cắm vào dùng."], { alt: ['pc computer'] }),
        mk("Máy ảnh kỹ thuật số", "máy ảnh", "digital camera", [800, 9000], 4, ['camera', 'dslr', 'photography'], ['security', 'cctv', 'surveillance', 'drone', 'vector'],
            ["Máy chụp nét, màu đẹp, hợp chụp kỷ yếu và đồ án.", "Bán kèm dây đeo và thẻ nhớ."], { alt: ['dslr camera', 'camera'] }),
        mk("Đồng hồ thông minh", "đồng hồ thông minh", "smartwatch", [300, 3000], 6, ['smartwatch', 'watch', 'fitness', 'tracker', 'wearable'], ['vector', 'illustration'],
            ["Theo dõi nhịp tim, bước chân và thông báo điện thoại.", "Pin dùng được vài ngày, dây đeo còn tốt."], { alt: ['smart watch', 'fitness tracker'] }),
        mk("Màn hình máy tính", "màn hình", "computer monitor", [600, 3000], 7, ['monitor', 'screen', 'display'], ['tv', 'television', 'vector', 'hospital', 'heart'],
            ["Màn hình sáng đều, không điểm chết, hợp làm việc và học online.", "Có đủ cổng kết nối và dây nguồn."], { alt: ['monitor screen', 'lcd monitor'] }),
        mk("RAM và linh kiện máy tính", "linh kiện", "computer ram memory", [150, 2500], 8, ['ram', 'memory', 'graphics', 'hardware', 'cpu', 'processor', 'motherboard'], ['brain', 'human', 'vector'],
            ["Linh kiện tháo máy, chạy ổn định, đã test trước khi bán.", "Nâng cấp máy cũ rất hợp, bao test."], { alt: ['graphics card', 'computer hardware'] }),
        mk("USB và ổ cứng di động", "usb", "usb flash drive", [50, 600], 9, ['usb', 'flash', 'drive', 'hard', 'storage'], ['vector', 'cloud', 'server'],
            ["Dung lượng lớn, tốc độ đọc ghi tốt, lưu đồ án và tài liệu tiện.", "Đã kiểm tra sạch, không lỗi bad sector."], { alt: ['external hard drive'] })
    ],
    "Sách": [
        mk("Đề cương và sách bài tập ôn thi", "ôn thi", "exam study", [10, 60], 1, ['exam', 'study', 'notes', 'workbook', 'test', 'homework'], ['ebook', 'tablet', 'phone', 'vector', 'cartoon'],
            ["Có đề cương và bài tập có lời giải, rất hợp ôn thi cuối kỳ.", "Một số trang có ghi chú, đánh dấu phần trọng tâm."], { alt: ['study notes', 'workbook'] }),
        mk("Sách kỹ năng sống và khởi nghiệp", "kỹ năng sống", "self help book", [15, 90], 3, ['book', 'books', 'reading', 'success', 'motivation', 'business'], ['ebook', 'tablet', 'kindle', 'phone', 'vector', 'cartoon'],
            ["Sách hay về kỹ năng và tư duy, đọc dễ hiểu.", "Sách còn đẹp, hợp bạn muốn phát triển bản thân."], { alt: ['business book', 'motivation book'] }),
        mk("Sách lập trình", "sách lập trình", "programming book", [30, 150], 5, ['programming', 'coding', 'code', 'computer', 'book', 'books'], ['ebook', 'tablet', 'kindle', 'vector', 'laptop'],
            ["Sách nhiều ví dụ thực hành, hợp sinh viên CNTT.", "Nội dung còn mới, ít ghi chú."], { alt: ['coding book', 'computer book'] }),
        mk("Tạp chí", "tạp chí", "magazine", [5, 40], 5, ['magazine', 'magazines'], ['fashion', 'vector', 'model'],
            ["Tạp chí còn nguyên, nội dung đa dạng để đọc thêm.", "Bán theo số hoặc cả bộ cho đỡ lẻ tẻ."], { alt: ['magazines'] }),
        mk("Truyện tranh và tiểu thuyết", "truyện", "comic books", [10, 60], 4, ['comic', 'comics', 'manga', 'book'], ['vector', 'superhero'],
            ["Bộ truyện đủ tập, giấy còn trắng, đọc giải trí rất đã.", "Pass lại cả bộ cho bạn nào thích."], { alt: ['manga'] }),
        mk("Sách nấu ăn", "sách nấu ăn", "cookbook", [15, 80], 6, ['cookbook', 'recipe', 'cooking', 'book'], ['vector'],
            ["Nhiều công thức dễ làm, hợp sinh viên tự nấu ở trọ.", "Sách còn đẹp, ảnh minh họa rõ ràng."], {})
    ],
    "Quần áo": [
        mk("Áo thun và áo sơ mi", "áo thun", "t-shirt", [30, 200], 0, ['t-shirt', 'tshirt', 'shirt', 'tee', 'clothing'], ['printing', 'factory', 'vector', 'fashion'],
            ["Áo vải mềm, mặc thoáng, không bai không xù.", "Form đẹp, giặt nhiều lần vẫn giữ màu."], { alt: ['shirt', 'polo shirt'], allowPeople: true }),
        mk("Quần thể thao", "quần thể thao", "sweatpants", [40, 200], 1, ['pants', 'sweatpants', 'trousers', 'clothing'], ['vector', 'factory'],
            ["Quần co giãn thoải mái, hợp tập thể thao và mặc nhà.", "Chun lưng còn chắc, không giãn."], { alt: ['sports pants', 'jogger pants'], allowPeople: true }),
        mk("Áo len và đồ mùa đông", "đồ mùa đông", "wool sweater", [50, 250], 2, ['sweater', 'wool', 'knit', 'knitted', 'winter', 'clothes'], ['christmas', 'vector'],
            ["Áo len dày dặn, giữ ấm tốt, không rụng lông.", "Mặc đi học những hôm trời lạnh rất hợp."], { alt: ['knitted sweater', 'winter clothes'], allowPeople: true }),
        mk("Áo lớp và áo đồng phục", "áo lớp", "polo shirt", [40, 150], 3, ['polo', 'uniform', 'shirt', 'clothing'], ['vector', 'military', 'police'],
            ["Áo lớp còn đẹp, in không bong tróc, bán lại cho bạn cùng khoa.", "Vải thoáng mát, size vừa."], { alt: ['uniform shirt', 'school uniform'], allowPeople: true }),
        mk("Mũ lưỡi trai", "mũ nón", "baseball cap", [20, 150], 5, ['cap', 'hat', 'caps', 'hats'], ['graduation', 'vector', 'chef'],
            ["Mũ che nắng tốt, quai chỉnh được size.", "Mũ còn form, không bẩn."], { alt: ['hat', 'cap'], allowPeople: true }),
        mk("Đồng hồ đeo tay", "đồng hồ", "wrist watch", [60, 500], 5, ['watch', 'wristwatch', 'belt'], ['smartwatch', 'vector', 'alarm'],
            ["Đồng hồ chạy chuẩn, dây còn tốt, đã thay pin mới.", "Kiểu dáng đơn giản, dễ phối đồ."], { alt: ['watch'] }),
        mk("Ô dù che mưa nắng", "ô dù", "umbrella", [20, 120], 6, ['umbrella'], ['vector', 'beach', 'garden'],
            ["Ô chắc, khung không gãy, bật mở trơn tru.", "Gọn nhẹ, bỏ vừa balo."], {})
    ],
    "Nội thất": [
        mk("Gối và bộ chăn ga", "chăn ga gối", "pillow bed", [60, 500], 0, ['pillow', 'pillows', 'bedding', 'blanket', 'bed', 'mattress'], ['hotel', 'vector', 'hospital', 'sleeping'],
            ["Chăn ga gối sạch sẽ, đã giặt sấy, nằm êm.", "Bộ dùng được cho giường ký túc xá."], { alt: ['bedding', 'blanket'] }),
        mk("Tủ quần áo vải", "tủ quần áo", "wardrobe", [200, 1200], 2, ['wardrobe', 'closet', 'cabinet', 'drawer'], ['vector', 'fashion', 'shop'],
            ["Tủ nhiều ngăn, khung chắc, dễ tháo lắp khi chuyển trọ.", "Đựng được nhiều quần áo cho phòng nhỏ."], { alt: ['closet', 'cabinet'] }),
        mk("Gương soi", "gương", "wall mirror", [50, 350], 3, ['mirror', 'mirrors'], ['selfie', 'vector', 'car', 'broken'],
            ["Gương trong, không ố, treo hoặc đặt bàn đều được.", "Khung chắc chắn, kích thước vừa phòng trọ."], { alt: ['mirror'] }),
        mk("Ghế xếp gọn", "ghế xếp", "folding chair", [40, 250], 4, ['chair', 'chairs', 'folding'], ['garden', 'beach', 'vector', 'wedding', 'stadium'],
            ["Ghế gấp gọn cất tủ dễ dàng, chịu lực tốt.", "Hợp kê bàn ăn mini hoặc ngồi học."], { alt: ['foldable chair'] }),
        mk("Tủ lạnh mini", "tủ lạnh mini", "mini fridge", [800, 3000], 5, ['fridge', 'refrigerator'], ['vector', 'supermarket', 'store'],
            ["Tủ chạy êm, làm lạnh tốt, hợp phòng trọ sinh viên.", "Tiết kiệm điện, dọn trọ nên pass lại."], { alt: ['small refrigerator', 'refrigerator'] }),
        mk("Giá phơi quần áo", "giá phơi", "clothes drying rack", [50, 300], 6, ['rack', 'laundry', 'drying', 'clothes', 'hanger'], ['vector', 'shop', 'store', 'fashion'],
            ["Giá phơi gấp gọn, chắc chắn, phơi được nhiều đồ.", "Không gỉ, dễ lau chùi."], { alt: ['clothes rack', 'laundry rack'] }),
        mk("Kệ giày dép", "kệ giày", "shoe rack", [60, 350], 7, ['shoe', 'shoes', 'rack', 'shelf'], ['vector', 'store', 'shop'],
            ["Kệ nhiều tầng gọn gàng, để được nhiều đôi giày.", "Dễ lắp ráp, kê cửa phòng rất hợp."], { alt: ['shoe shelf'] }),
        mk("Thùng rác văn phòng", "thùng rác", "trash can", [20, 150], 7, ['trash', 'bin', 'garbage', 'waste', 'dustbin'], ['pollution', 'landfill', 'vector'],
            ["Thùng có nắp, dễ vệ sinh, hợp để phòng trọ.", "Dung tích vừa, không bị nứt."], { alt: ['waste bin', 'dustbin'] }),
        mk("Chậu cây cảnh mini", "cây cảnh", "small potted plant", [20, 200], 8, ['plant', 'plants', 'succulent', 'pot', 'cactus', 'houseplant'], ['garden', 'forest', 'vector'],
            ["Cây khỏe, dễ chăm, đặt bàn học trang trí rất xinh.", "Bán kèm chậu, hợp góc học tập."], { alt: ['succulent plant', 'houseplant'] }),
        mk("Tranh treo tường", "tranh", "wall art picture frame", [40, 300], 8, ['frame', 'picture', 'painting', 'wall', 'art'], ['vector', 'museum', 'gallery'],
            ["Tranh đẹp, khung chắc, trang trí phòng trọ thêm sinh động.", "Dễ treo, không cần khoan tường."], { alt: ['picture frame', 'wall painting'] }),
        mk("Đồng hồ treo tường", "đồng hồ treo", "wall clock", [40, 250], 9, ['clock', 'clocks'], ['alarm', 'vector'],
            ["Đồng hồ chạy chuẩn, kim êm, treo tường rất hợp.", "Đã thay pin mới."], { alt: ['clock'] }),
        mk("Đèn ngủ để bàn", "đèn ngủ", "night lamp", [40, 250], 9, ['lamp', 'light', 'night'], ['street', 'neon', 'christmas', 'festival', 'moon'],
            ["Ánh sáng dịu, không chói mắt, hợp đặt đầu giường.", "Đèn nhỏ gọn, tiết kiệm điện."], { alt: ['bedside lamp', 'night light'] }),
        mk("Giá đỡ laptop", "giá đỡ laptop", "laptop stand", [60, 350], 10, ['laptop', 'stand', 'holder', 'desk'], ['vector', 'smartphone'],
            ["Giá chỉnh được độ cao, tản nhiệt tốt, đỡ mỏi cổ khi học.", "Gấp gọn mang theo được."], { alt: ['laptop riser'] }),
        mk("Đồ trang trí và móc treo", "decor", "wall decor", [20, 200], 11, ['decor', 'decoration', 'wall', 'hooks', 'hook'], ['christmas', 'vector', 'wedding', 'festival'],
            ["Móc treo chắc, trang trí góc học tập thêm gọn gàng.", "Đồ decor xinh, dễ phối với mọi phòng."], { alt: ['wall hooks', 'room decoration'] })
    ],
    "Văn phòng phẩm": [
        mk("Bìa hồ sơ và file tài liệu", "bìa hồ sơ", "document folder", [10, 60], 2, ['folder', 'binder', 'file', 'document'], ['computer', 'digital', 'vector', 'laptop', 'cloud'],
            ["Bìa còn mới, đựng được nhiều tài liệu, không rách.", "Bán theo set cho tiện."], { alt: ['file folder', 'binder'] }),
        mk("Thước và compa", "thước compa", "ruler", [5, 40], 3, ['ruler', 'compass', 'geometry', 'protractor'], ['vector', 'tape'],
            ["Bộ dụng cụ vẽ kỹ thuật đủ món, còn chính xác.", "Hợp môn vẽ kỹ thuật và hình học."], { alt: ['compass drawing', 'geometry set'] }),
        mk("Bảng kẹp tài liệu", "kẹp tài liệu", "clipboard", [10, 60], 4, ['clipboard', 'clip', 'clips', 'paper'], ['vector', 'computer'],
            ["Bảng kẹp chắc, mặt phẳng, viết đi thực tế rất tiện.", "Nhẹ, bền."], { alt: ['paper clips', 'clip'] }),
        mk("Sticker và washi tape", "sticker", "stickers", [5, 50], 5, ['sticker', 'stickers', 'tape', 'craft', 'handmade'], ['vector', 'laptop'],
            ["Nhiều mẫu xinh để trang trí sổ và bullet journal.", "Còn nguyên, chưa dùng nhiều."], { alt: ['washi tape', 'craft supplies'] }),
        mk("Dập ghim", "dập ghim", "stapler", [10, 80], 6, ['stapler', 'staples'], ['vector'],
            ["Dập êm, ghim chắc, dùng cho tài liệu và đồ án.", "Kèm hộp ghim dự phòng."], {})
    ],
    "Thể thao": [
        mk("Giày đá bóng", "giày đá bóng", "football boots", [100, 600], 0, ['boots', 'cleats', 'shoes', 'football', 'soccer'], ['vector', 'american', 'rugby'],
            ["Giày bám sân tốt, đế còn nguyên, đá sân cỏ nhân tạo ổn.", "Đã vệ sinh sạch, form ôm chân."], { alt: ['soccer cleats', 'cleats'] }),
        mk("Túi đựng vợt và túi thể thao", "túi thể thao", "sports bag", [60, 350], 1, ['bag', 'duffel', 'gym', 'sports'], ['vector', 'shopping'],
            ["Túi nhiều ngăn, bỏ vừa vợt và quần áo thay.", "Khóa kéo trơn tru, dây đeo chắc."], { alt: ['gym bag', 'duffel bag'] }),
        mk("Găng tay tập gym", "găng tay", "gym gloves", [30, 150], 2, ['gloves', 'glove', 'fitness', 'workout'], ['boxing', 'vector', 'winter'],
            ["Găng đệm êm, chống trượt khi nâng tạ.", "Thoáng tay, không bị hôi."], { alt: ['workout gloves', 'fitness gloves'] }),
        mk("Mũ bảo hiểm xe đạp", "mũ bảo hiểm", "bicycle helmet", [60, 500], 3, ['helmet', 'bicycle', 'bike', 'cycling'], ['motorcycle', 'race', 'vector'],
            ["Mũ nhẹ, thoáng khí, quai điều chỉnh vừa đầu.", "Chưa va chạm, an toàn."], { alt: ['bike helmet', 'bicycle'] }),
        mk("Kính bơi", "kính bơi", "swimming goggles", [30, 200], 4, ['goggles', 'swimming', 'swim', 'swimwear'], ['vector'],
            ["Kính chống đọng sương, ôm mặt không rò nước.", "Dây đeo còn đàn hồi tốt."], { alt: ['swim goggles', 'swimming'] }),
        mk("Vòng đeo tay đếm bước", "đếm bước", "pedometer", [50, 400], 5, ['pedometer', 'tracker', 'fitness', 'band', 'wearable'], ['vector'],
            ["Đếm bước chính xác, theo dõi giấc ngủ, pin dùng nhiều ngày.", "Dây còn mới, đủ sạc."], { alt: ['fitness band', 'step counter'] })
    ]
};
for (const [cat, items] of Object.entries(EXTRA_ITEMS)) {
    if (!categoryData[cat]) categoryData[cat] = [];
    categoryData[cat].push(...items);
}

// Món có sẵn từ trước: vị trí loại (subcategory) tương ứng
const SUB_INDEX = {
    "Giáo trình đại học": 0, "Từ điển và sách học tiếng Anh": 2, "Combo sách đọc thêm": 4,
    "Laptop văn phòng": 2, "Chuột máy tính": 7, "Bàn phím cơ": 7, "Cáp sạc điện thoại": 7, "Tai nghe": 5, "Loa bluetooth": 5, "Sạc dự phòng": 7,
    "Áo khoác": 0, "Giày sneaker": 4, "Balo": 4, "Áo hoodie": 2, "Quần jean": 1,
    "Bàn học gỗ": 1, "Đèn bàn học": 1, "Ghế xoay văn phòng": 1, "Kệ sách": 2, "Quạt để bàn": 12,
    "Sổ tay ghi chép": 1, "Bộ bút viết": 0, "Máy tính cầm tay": 3,
    "Vợt cầu lông": 1, "Quả bóng đá": 0, "Dây nhảy thể dục": 5, "Tạ tay": 2, "Thảm tập yoga": 2, "Quả bóng rổ": 6,
    "Ấm đun nước siêu tốc": 0, "Bình nước giữ nhiệt": 0, "Hộp cơm văn phòng": 0
};
for (const [cat, items] of Object.entries(categoryData)) {
    for (const it of items) {
        if (it.sub === undefined && SUB_INDEX[it.name] !== undefined) it.sub = SUB_INDEX[it.name];
    }
}

// Giá trị subcategory (đúng chuỗi mà giao diện dùng để lọc) của một món
function subcategoryOf(category, item) {
    const opts = PRODUCT_SUBCATEGORIES[category] || [];
    if (item.sub !== undefined && opts[item.sub]) return opts[item.sub].value;
    return classifyProductSubcategory({ category, title: item.name, description: '', tags: [item.tag] });
}

// ==========================================
// NỘI DUNG MÔ TẢ (khớp theo tình trạng)
// ==========================================
const CONDITIONS = [
    { value: 'Tốt', weight: 35 },
    { value: 'Khá', weight: 35 },
    { value: 'Đã dùng nhiều', weight: 22 },
    { value: 'Cần sửa chữa', weight: 8 }
];

const QUALITY_BY_CONDITION = {
    'Tốt': [
        "Còn rất mới, dùng ít, hoạt động bình thường.",
        "Ngoại hình gần như mới, mình giữ gìn kỹ."
    ],
    'Khá': [
        "Có vài vết xước nhẹ do dùng hằng ngày, không ảnh hưởng sử dụng.",
        "Dùng ổn định, chỉ hơi bụi, lau qua là sạch."
    ],
    'Đã dùng nhiều': [
        "Dùng khá lâu nên có dấu hiệu cũ, bù lại giá mềm.",
        "Ngoại hình cũ rõ nhưng vẫn dùng tốt, bạn nào cần đồ rẻ thì lấy."
    ],
    'Cần sửa chữa': [
        "Có lỗi nhỏ cần sửa nên mình để giá thấp, bạn xem kỹ trước khi mua nhé.",
        "Đồ còn lỗi nhẹ, mình ghi rõ để bạn cân nhắc, giá đã giảm nhiều."
    ]
};

const reasons = [
    "Sắp ra trường dọn trọ nên mình cần pass lại gấp.",
    "Mua dư không dùng tới nên thanh lý.",
    "Kẹt tiền đóng học phí nên đành pass lại.",
    "Dọn phòng thấy dư món này nên bán lại cho bạn nào cần."
];

const offers = [
    "Freeship quanh khu vực KTX.",
    "Có fix nhẹ cho bạn sinh viên nhiệt tình.",
    "Giao dịch trực tiếp tại cổng trường."
];

const prefixes = ["Thanh lý", "Pass nhanh", "Góc dọn trọ", "Bán rẻ"];

// ==========================================
// TIỆN ÍCH
// ==========================================
const getRandomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const getRandomElement = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function weightedPick(list) {
    const total = list.reduce((s, x) => s + x.weight, 0);
    let r = Math.random() * total;
    for (const x of list) {
        r -= x.weight;
        if (r <= 0) return x.value;
    }
    return list[0].value;
}

// Kiểm tra tag của ảnh: từ đơn so khớp nguyên từ, cụm từ (có dấu cách) so khớp chuỗi
function hasAny(tagsLower, wordSet, list) {
    return list.some((w) => (w.includes(' ') ? tagsLower.includes(w) : wordSet.has(w)));
}

// ==========================================
// KHU VỰC: tỉnh/thành, trường, trường location theo enum thật của model
// ==========================================
const has = (path) => !!Product.schema.path(path);
const locationEnum = (has('location') && Product.schema.path('location').enumValues) || [];

// Tỉnh/thành của sản phẩm nằm ở trường "location" (enum = utils/provinces).
// Không có enum thì mới dùng PROVINCE_IDS của config/schools.js.
const PROVINCE_IDS = locationEnum.length
    ? locationEnum
    : ((areas && Array.isArray(areas.PROVINCE_IDS)) ? areas.PROVINCE_IDS : []);

// Trả về các trường khu vực của sản phẩm, chỉ điền trường mà model thật sự có
function areaFields(province) {
    const f = {};
    if (has('location')) f.location = province || (locationEnum.length ? getRandomElement(locationEnum) : undefined);
    if (province && has('provinceId')) f.provinceId = province;
    return f;
}

// ==========================================
// PIXABAY + CACHE 24H
// ==========================================
let cache = {};
try {
    cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
} catch (_) {
    cache = {};
}

function saveCache() {
    try {
        fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
    } catch (_) { /* bỏ qua lỗi ghi cache */ }
}

async function fetchHits(query) {
    const c = cache[query];
    if (c && Date.now() - c.time < CACHE_TTL) return c.hits;
    if (!PIXABAY_KEY) throw new Error('thiếu PIXABAY_API_KEY');

    const params = new URLSearchParams({
        key: PIXABAY_KEY,
        q: query,
        image_type: 'photo',
        per_page: '200',
        safesearch: 'true',
        min_width: '500'
    });
    const res = await fetch(`https://pixabay.com/api/?${params}`);
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Pixabay ${res.status} ${body.slice(0, 80)}`);
    }
    const data = await res.json();
    const hits = (data.hits || []).map((h) => ({
        id: h.id,
        url: h.webformatURL,
        tags: h.tags || ''
    }));
    cache[query] = { time: Date.now(), hits };
    saveCache();
    return hits;
}

function filterHits(hits, item) {
    const seen = new Set();
    const result = [];
    for (const h of hits) {
        if (seen.has(h.id)) continue;
        seen.add(h.id);
        const tagsLower = h.tags.toLowerCase();
        const words = new Set(tagsLower.split(/[^a-z]+/).filter(Boolean));
        if (!hasAny(tagsLower, words, item.must)) continue;
        if (hasAny(tagsLower, words, item.exclude || [])) continue;
        if (!item.allowPeople && hasAny(tagsLower, words, PEOPLE_WORDS)) continue;
        result.push({ id: h.id, url: h.url });
        if (result.length >= POOL_SIZE) break;
    }
    return result;
}

// Gom ảnh cho một món: query chính trước, thiếu thì thử thêm query dự phòng (item.alt). Trả về [{ id, url }]
async function collectImages(item) {
    const queries = [item.query, ...(item.alt || [])];
    const found = [];
    const seen = new Set();
    for (const q of queries) {
        if (found.length >= POOL_SIZE) break;
        try {
            const hits = await fetchHits(q);
            for (const h of filterHits(hits, item)) {
                if (seen.has(h.id)) continue;
                seen.add(h.id);
                found.push(h);
                if (found.length >= POOL_SIZE) break;
            }
        } catch (e) {
            console.warn(`   ⚠️ Lỗi tìm ảnh "${q}" (${item.name}): ${e.message}`);
        }
    }
    return found;
}

// ==========================================
// THƯ VIỆN ẢNH LOCAL (tải 1 lần, dùng mãi)
// ==========================================
let library = {};
try {
    library = JSON.parse(fs.readFileSync(LIBRARY_FILE, 'utf8'));
} catch (_) {
    library = {};
}

function saveLibrary() {
    try {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(LIBRARY_FILE, JSON.stringify(library, null, 1));
    } catch (_) { /* bỏ qua lỗi ghi thư viện */ }
}

// Đường dẫn lưu vào DB. IMAGE_BASE_URL để trống thì là đường dẫn tương đối /uploads/seed/xxx.jpg
const toPublic = (file) => `${IMAGE_BASE_URL}/uploads/seed/${file}`;

// Các file ảnh của một món còn tồn tại trên đĩa
function libraryGet(name) {
    return (library[name] || []).filter((f) => {
        try { return fs.statSync(path.join(UPLOAD_DIR, f)).size > 1024; } catch (_) { return false; }
    });
}

// Tải ảnh về uploads/seed. Tên file theo id Pixabay nên ổn định, đã có file thì không tải lại.
async function downloadImage(h) {
    const name = `pb-${h.id}.jpg`;
    const file = path.join(UPLOAD_DIR, name);
    try {
        if (fs.statSync(file).size > 1024) return name;
    } catch (_) { /* chưa có file */ }

    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(h.url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 1024) throw new Error('ảnh rỗng');
            fs.writeFileSync(file, buf);
            await sleep(150);
            return name;
        } catch (e) {
            if (attempt === 3) {
                console.warn(`     ⚠️ Không tải được ảnh ${h.id}: ${e.message}`);
                return null;
            }
            await sleep(500 * attempt);
        }
    }
    return null;
}

// Ảnh minh họa dạng SVG (lưu local) dùng khi không tải được ảnh thật, để sản phẩm không bao giờ bị vỡ ảnh
const CATEGORY_EMOJI = {
    'Sách': '📚', 'Điện tử': '💻', 'Quần áo': '👕', 'Nội thất': '🪑',
    'Văn phòng phẩm': '✏️', 'Thể thao': '🏀', 'Khác': '📦'
};
const slugify = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const xmlEscape = (str) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function makePlaceholders(item, category) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const emoji = CATEGORY_EMOJI[category] || '📦';
    return [24, 200, 150, 280].map((hue, i) => {
        const name = `ph-${slugify(item.name)}-${i + 1}.svg`;
        const file = path.join(UPLOAD_DIR, name);
        if (!fs.existsSync(file)) {
            fs.writeFileSync(file,
                `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">` +
                `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
                `<stop offset="0" stop-color="hsl(${hue} 85% 62%)"/><stop offset="1" stop-color="hsl(${hue + 30} 80% 45%)"/>` +
                `</linearGradient></defs><rect width="640" height="640" fill="url(#g)"/>` +
                `<text x="320" y="320" font-size="160" text-anchor="middle">${emoji}</text>` +
                `<text x="320" y="440" font-size="42" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial, sans-serif">${xmlEscape(item.name)}</text>` +
                `</svg>`);
        }
        return toPublic(name);
    });
}

// ==========================================
// SEEDER
// ==========================================
const runSeeder = async () => {
    try {
        if (!PIXABAY_KEY) {
            console.log('ℹ️ Không có PIXABAY_API_KEY: chỉ dùng ảnh đã tải sẵn trong uploads/seed, món nào thiếu sẽ dùng ảnh minh họa.');
        }
        if (PROVINCE_IDS.length === 0) {
            console.log('⚠️ Không đọc được danh sách tỉnh/thành (Product.location enum / config/schools.js): sản phẩm sẽ không được chia theo tỉnh.');
        } else {
            console.log(`ℹ️ ${PROVINCE_IDS.length} tỉnh/thành lấy từ ${locationEnum.length ? 'Product.location (utils/provinces)' : 'config/schools.js'}`);
        }

        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nola2hand');
        console.log('✅ Đã kết nối MongoDB thành công');

        // Chỉ dùng 20 user mới (23120001 -> 23120020@nlu.edu.vn); nếu chưa có thì dùng tất cả user
        let sellers = await User.find({ email: /^23120\d{3}@nlu\.edu\.vn$/ });
        if (sellers.length === 0) {
            console.log('⚠️ Chưa có user 23120xxx, chuyển sang dùng toàn bộ user trong DB.');
            sellers = await User.find();
        }
        if (sellers.length === 0) {
            console.log('❌ Lỗi: Database chưa có user nào! Chạy node createMultipleUsers.js trước.');
            process.exit(1);
        }
        console.log(`👥 Sẽ gán sản phẩm cho ${sellers.length} người bán`);
        const sellerCount = new Map(sellers.map((u) => [String(u._id), 0]));

        // 1. Tạo pool ảnh cho từng món, chỉ giữ ảnh khớp tag
        console.log('🔎 Đang tìm và lọc ảnh trên Pixabay...');
        const pools = [];
        for (const [category, items] of Object.entries(categoryData)) {
            for (const item of items) {
                let images = [];
                let fromLibrary = false;

                if (DOWNLOAD_IMAGES) {
                    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
                    let files = libraryGet(item.name);
                    if (files.length >= MIN_IMAGES) {
                        fromLibrary = true; // đã tải trước đó: không cần mạng
                    } else {
                        const hits = await collectImages(item);
                        files = [];
                        for (const h of hits) {
                            const f = await downloadImage(h);
                            if (f) files.push(f);
                        }
                        if (files.length >= MIN_IMAGES) {
                            library[item.name] = files;
                            saveLibrary();
                        }
                    }
                    if (files.length >= MIN_IMAGES) {
                        images = files.map(toPublic);
                    } else {
                        images = makePlaceholders(item, category);
                        console.log(`     🎨 Không tải được ảnh thật cho "${item.name}", dùng ảnh minh họa.`);
                    }
                } else {
                    images = (await collectImages(item)).map((h) => h.url);
                }

                const warn = images.length < MIN_POOL_WARN ? '  ⚠️ ít ảnh, nên đổi query' : '';
                console.log(`   • ${item.name}: ${images.length} ảnh${fromLibrary ? ' (thư viện local)' : ''}${warn}`);

                if (images.length >= MIN_IMAGES) {
                    pools.push({ category, item, images, subcategory: subcategoryOf(category, item) });
                } else {
                    console.log(`     ❌ Bỏ qua "${item.name}" vì chưa đủ ${MIN_IMAGES} ảnh khớp. Đổi query/must/exclude của món này rồi chạy lại.`);
                }
                if (!fromLibrary) await sleep(300);
            }
        }

        if (pools.length === 0) {
            console.log('❌ Không có ảnh nào hợp lệ. Kiểm tra mạng hoặc PIXABAY_API_KEY.');
            process.exit(1);
        }

        // 2. Lập kế hoạch: mỗi (tỉnh/thành x loại) có ít nhất PER_SUB sản phẩm
        //    (loại = subcategory, lọc theo danh mục + loại + tỉnh luôn có kết quả)
        const poolsBySub = new Map(); // "danh mục|loại" -> các món
        for (const pl of pools) {
            const key = `${pl.category}|${pl.subcategory}`;
            if (!poolsBySub.has(key)) poolsBySub.set(key, []);
            poolsBySub.get(key).push(pl);
        }
        const subKeys = [...poolsBySub.keys()];
        const provinces = PROVINCE_IDS.length ? PROVINCE_IDS : [null];

        // Loại nào giao diện có mà seed chưa có món nào thì báo ra
        const missingSubs = [];
        for (const [cat, opts] of Object.entries(PRODUCT_SUBCATEGORIES)) {
            for (const o of opts) if (!poolsBySub.has(`${cat}|${o.value}`)) missingSubs.push(`${cat} > ${o.value}`);
        }
        if (missingSubs.length) {
            console.log(`⚠️ ${missingSubs.length} loại chưa có món nào (thiếu ảnh hoặc chưa khai báo):`);
            missingSubs.forEach((m) => console.log(`     - ${m}`));
        }

        const slots = [];
        for (const pid of provinces) {
            for (const key of subKeys) {
                for (let k = 0; k < PER_SUB; k++) slots.push({ pid, key });
            }
        }
        const total = Math.max(MIN_TOTAL_PRODUCTS, slots.length);
        while (slots.length < total) {
            slots.push({ pid: getRandomElement(provinces), key: getRandomElement(subKeys) });
        }
        const plan = shuffle(slots);
        const categories = [...new Set(pools.map((x) => x.category))];

        // 3. Xóa sản phẩm cũ và tạo mới
        console.log('🗑️ Đang xóa toàn bộ sản phẩm cũ...');
        await Product.deleteMany({});

        console.log(`⚙️ Đang tạo ${total} sản phẩm (${provinces.length} tỉnh/thành x ${subKeys.length} loại thuộc ${categories.length} danh mục, tối thiểu ${PER_SUB} mỗi ô)...`);
        const now = Date.now();
        const productsData = [];
        let sellerQueue = [];

        for (let i = 0; i < total; i++) {
            if (sellerQueue.length === 0) sellerQueue = shuffle(sellers);
            const seller = sellerQueue.pop();
            sellerCount.set(String(seller._id), sellerCount.get(String(seller._id)) + 1);

            const { pid, key } = plan[i];
            const { category, item, images, subcategory } = getRandomElement(poolsBySub.get(key));

            const title = Math.random() > 0.4
                ? `${getRandomElement(prefixes)} ${item.name}`
                : item.name;

            const condition = weightedPick(CONDITIONS);

            const parts = [`${item.name}.`];
            if (condition !== 'Cần sửa chữa') parts.push(getRandomElement(item.details));
            parts.push(getRandomElement(QUALITY_BY_CONDITION[condition]));
            parts.push(getRandomElement(reasons));
            parts.push(getRandomElement(offers));

            const rawPrice = getRandomInt(item.price[0], item.price[1]) * 1000;
            const price = Math.max(5000, Math.round(rawPrice / 5000) * 5000);

            const imageCount = getRandomInt(MIN_IMAGES, Math.min(MAX_IMAGES, images.length));
            const productImages = shuffle(images).slice(0, imageCount);

            productsData.push({
                userId: seller._id,
                title,
                description: parts.join(' '),
                price,
                category,
                subcategory,
                condition,
                ...areaFields(pid),
                images: productImages,
                tags: [category.toLowerCase(), item.tag, 'pass đồ', 'sinh viên'],
                status: Math.random() > 0.15 ? 'Available' : 'Sold',
                isApproved: true,
                viewCount: getRandomInt(5, 200),
                favoriteCount: getRandomInt(0, 20),
                createdAt: new Date(now - getRandomInt(0, 45 * 24 * 60) * 60 * 1000)
            });
        }

        await Product.insertMany(productsData);

        const imgStats = { 3: 0, 4: 0 };
        productsData.forEach((p) => { imgStats[p.images.length] = (imgStats[p.images.length] || 0) + 1; });
        console.log(`\n🖼️  Số ảnh mỗi sản phẩm: 3 ảnh = ${imgStats[3]}, 4 ảnh = ${imgStats[4]}, sản phẩm có dưới ${MIN_IMAGES} ảnh = ${productsData.filter((p) => p.images.length < MIN_IMAGES).length}`);

        if (provinces[0] !== null) {
            const perProvince = new Map();
            productsData.forEach((p) => perProvince.set(p.location, (perProvince.get(p.location) || 0) + 1));
            const counts = [...perProvince.values()];
            console.log(`🗺️  Phủ ${perProvince.size}/${provinces.length} tỉnh/thành, mỗi tỉnh ${Math.min(...counts)}-${Math.max(...counts)} sản phẩm`);
        }

        console.log('\n📊 Số sản phẩm mỗi người bán:');
        for (const u of sellers) {
            console.log(`   ${u.studentId || u.email}  ${u.name}: ${sellerCount.get(String(u._id))} sản phẩm`);
        }
        console.log(`\n✨ HOÀN THÀNH! Đã import ${productsData.length} sản phẩm.`);
        console.log(`   Số món có ảnh: ${pools.length}/${Object.values(categoryData).flat().length}`);
        process.exit(0);
    } catch (error) {
        console.error('\n❌ LỖI:', error.message);
        process.exit(1);
    }
};

runSeeder();