const { randomInt } = require('crypto');
const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const Product = require('../models/Product');
const provinces = require('../utils/provinces');

const applyChanges = process.argv.includes('--apply');

function incrementCount(counts, location) {
  const key = location || '(trống)';
  counts.set(key, (counts.get(key) || 0) + 1);
}

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const swapIndex = randomInt(index + 1);
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nola2hand');

  const products = await Product.find({})
    .select('_id location')
    .lean();
  const currentCounts = new Map();
  const plannedCounts = new Map();

  for (const product of products) {
    incrementCount(currentCounts, product.location);
  }

  shuffle(products);
  const operations = products.map((product, index) => {
    const location = provinces[index % provinces.length];
    incrementCount(plannedCounts, location);
    return {
      updateOne: {
        filter: { _id: product._id },
        update: { $set: { location } }
      }
    };
  });

  console.log(`Chế độ: ${applyChanges ? 'cập nhật' : 'xem trước'}`);
  console.log(`Tổng sản phẩm: ${products.length}`);
  console.log('Địa điểm hiện tại:');
  for (const [location, count] of currentCounts) {
    console.log(`  ${location}: ${count}`);
  }
  console.log('Phân bổ tỉnh/thành dự kiến:');
  for (const [province, count] of plannedCounts) {
    console.log(`  ${province}: ${count}`);
  }

  if (applyChanges && operations.length > 0) {
    let updated = 0;
    for (let start = 0; start < operations.length; start += 500) {
      const result = await Product.bulkWrite(operations.slice(start, start + 500), { ordered: false });
      updated += result.modifiedCount;
    }
    console.log(`Đã phân bổ địa điểm cho ${updated} sản phẩm.`);
  } else if (!applyChanges) {
    console.log('Chạy lại với --apply để lưu phân bổ tỉnh/thành.');
  }
}

run()
  .catch((error) => {
    console.error('Không thể phân bổ địa điểm sản phẩm:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
