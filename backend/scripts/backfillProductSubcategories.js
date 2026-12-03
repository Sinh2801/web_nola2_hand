const mongoose = require('mongoose');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const Product = require('../models/Product');
const { classifyProductSubcategory } = require('../utils/productSubcategories');

const applyChanges = process.argv.includes('--apply');
const missingSubcategoryFilter = {
  $or: [
    { subcategory: { $exists: false } },
    { subcategory: null },
    { subcategory: '' }
  ]
};

async function run() {
  const counts = new Map();
  let processed = 0;
  let modified = 0;
  let operations = [];

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nola2hand');

  const products = Product.find(missingSubcategoryFilter)
    .select('_id category title description tags')
    .lean()
    .cursor();

  for await (const product of products) {
    const subcategory = classifyProductSubcategory(product);
    const category = product.category || 'Khác';
    const countKey = `${category}: ${subcategory}`;
    counts.set(countKey, (counts.get(countKey) || 0) + 1);
    processed++;

    if (applyChanges) {
      operations.push({
        updateOne: {
          filter: { _id: product._id, ...missingSubcategoryFilter },
          update: { $set: { subcategory } }
        }
      });

      if (operations.length >= 500) {
        const result = await Product.bulkWrite(operations, { ordered: false });
        modified += result.modifiedCount;
        operations = [];
      }
    }
  }

  if (operations.length > 0) {
    const result = await Product.bulkWrite(operations, { ordered: false });
    modified += result.modifiedCount;
  }

  console.log(`Chế độ: ${applyChanges ? 'cập nhật' : 'xem trước'}`);
  console.log(`Sản phẩm chưa có loại: ${processed}`);
  for (const [subcategory, count] of counts) {
    console.log(`  ${subcategory}: ${count}`);
  }
  if (applyChanges) {
    console.log(`Đã gắn loại cho ${modified} sản phẩm.`);
  } else {
    console.log('Chạy lại với --apply để lưu các loại sản phẩm.');
  }
}

run()
  .catch((error) => {
    console.error('Không thể gắn loại sản phẩm:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
