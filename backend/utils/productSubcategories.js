const PRODUCT_SUBCATEGORIES = {
  'Điện tử': [
    { value: 'điện thoại smartphone iphone android', keywords: ['điện thoại', 'smartphone', 'iphone', 'android', 'samsung', 'xiaomi', 'oppo', 'redmi'] },
    { value: 'máy tính bảng tablet ipad', keywords: ['máy tính bảng', 'tablet', 'ipad'] },
    { value: 'laptop máy tính xách tay notebook', keywords: ['laptop', 'máy tính xách tay', 'notebook', 'macbook'] },
    { value: 'máy tính để bàn desktop pc', keywords: ['máy tính để bàn', 'desktop', 'pc', 'case máy tính'] },
    { value: 'máy ảnh camera máy quay camcorder', keywords: ['máy ảnh', 'máy quay', 'camera', 'camcorder', 'canon', 'nikon'] },
    { value: 'tivi tv âm thanh loa speaker', keywords: ['tivi', 'âm thanh', 'loa', 'speaker', 'soundbar', 'tai nghe'] },
    { value: 'đồng hồ thông minh smartwatch thiết bị đeo', keywords: ['đồng hồ thông minh', 'smartwatch', 'vòng tay thông minh', 'fitness tracker'] },
    { value: 'màn hình monitor phụ kiện điện tử', keywords: ['màn hình', 'monitor', 'phụ kiện điện tử', 'cáp sạc', 'adapter', 'chuột máy tính', 'bàn phím'] },
    { value: 'ram cpu card linh kiện', keywords: ['linh kiện', 'ram', 'cpu', 'card màn hình', 'gpu', 'mainboard'] },
    { value: 'khác', keywords: [] }
  ],
  'Sách': [
    { value: 'giáo trình đại học môn học ngành', keywords: ['giáo trình', 'sách giáo khoa', 'textbook'] },
    { value: 'tham khảo bài tập đề cương ôn thi', keywords: ['tham khảo', 'bài tập', 'đề cương', 'ôn thi'] },
    { value: 'ngoại ngữ toeic ielts hsk', keywords: ['ngoại ngữ', 'tiếng anh', 'toeic', 'ielts', 'hsk', 'tiếng nhật', 'tiếng hàn'] },
    { value: 'kỹ năng sống khởi nghiệp', keywords: ['kỹ năng sống', 'khởi nghiệp', 'phát triển bản thân'] },
    { value: 'tiểu thuyết truyện light novel manga', keywords: ['tiểu thuyết', 'truyện', 'light novel', 'manga', 'comic'] },
    { value: 'tạp chí học lập trình marketing', keywords: ['tạp chí', 'lập trình', 'marketing', 'công nghệ'] },
    { value: 'khác', keywords: [] }
  ],
  'Quần áo': [
    { value: 'áo thun áo sơ mi áo khoác', keywords: ['áo thun', 'áo sơ mi', 'áo khoác', 'hoodie'] },
    { value: 'quần jeans quần tây quần thể thao', keywords: ['quần jeans', 'quần jean', 'quần tây', 'quần thể thao'] },
    { value: 'đồ mùa đông áo hoodie', keywords: ['đồ mùa đông', 'áo len', 'áo hoodie', 'áo giữ nhiệt'] },
    { value: 'đồng phục sinh viên áo khoác khoa áo lớp', keywords: ['đồng phục', 'áo lớp', 'áo khoa'] },
    { value: 'giày dép balo túi xách', keywords: ['giày', 'dép', 'balo', 'ba lô', 'túi xách'] },
    { value: 'phụ kiện mũ nón đồng hồ thắt lưng', keywords: ['phụ kiện', 'mũ', 'nón', 'đồng hồ', 'thắt lưng'] },
    { value: 'khác', keywords: [] }
  ],
  'Văn phòng phẩm': [
    { value: 'bút bi bút chì bút highlight', keywords: ['bút bi', 'bút chì', 'bút highlight', 'bút'] },
    { value: 'tập vở sổ tay giấy note', keywords: ['tập', 'vở', 'sổ tay', 'giấy note'] },
    { value: 'file tài liệu bìa hồ sơ kẹp giấy', keywords: ['file tài liệu', 'bìa hồ sơ', 'kẹp giấy', 'bìa còng'] },
    { value: 'máy tính cầm tay thước compa', keywords: ['máy tính cầm tay', 'thước', 'compa'] },
    { value: 'bảng vẽ kẹp tài liệu khay để bút', keywords: ['bảng vẽ', 'kẹp tài liệu', 'khay để bút'] },
    { value: 'handmade sổ bullet journal sticker', keywords: ['handmade', 'bullet journal', 'sticker', 'đồ thủ công'] },
    { value: 'khác', keywords: [] }
  ],
  'Thể thao': [
    { value: 'bóng đá giày bóng áo đấu', keywords: ['bóng đá', 'giày đá bóng', 'áo đấu'] },
    { value: 'cầu lông vợt cầu túi thể thao', keywords: ['cầu lông', 'vợt cầu lông', 'quả cầu'] },
    { value: 'gym yoga thảm tập găng tay dây kháng lực', keywords: ['gym', 'yoga', 'thảm tập', 'găng tay', 'dây kháng lực'] },
    { value: 'xe đạp nón bảo hiểm chai nước thể thao', keywords: ['xe đạp', 'nón bảo hiểm', 'chai nước thể thao'] },
    { value: 'đồ bơi kính bơi áo khoác thể thao', keywords: ['đồ bơi', 'kính bơi', 'áo bơi'] },
    { value: 'đồng hồ đếm bước dây nhảy thiết bị', keywords: ['đồng hồ đếm bước', 'dây nhảy', 'thiết bị thể thao'] },
    { value: 'khác', keywords: [] }
  ],
  'Nội thất': [
    { value: 'giường nệm chăn ga gối', keywords: ['giường', 'nệm', 'chăn ga', 'gối'] },
    { value: 'bàn học ghế học đèn bàn', keywords: ['bàn học', 'ghế học', 'đèn bàn'] },
    { value: 'tủ quần áo kệ sách tab đầu giường', keywords: ['tủ quần áo', 'kệ sách', 'tab đầu giường'] },
    { value: 'rèm cửa gương thảm trải sàn', keywords: ['rèm cửa', 'gương', 'thảm trải sàn'] },
    { value: 'bàn ăn mini ghế xếp', keywords: ['bàn ăn', 'ghế xếp'] },
    { value: 'tủ lạnh mini kệ chén bếp điện nhỏ', keywords: ['tủ lạnh mini', 'kệ chén', 'bếp điện'] },
    { value: 'kệ để đồ giá phơi quần áo', keywords: ['kệ để đồ', 'giá phơi quần áo'] },
    { value: 'thùng rác kệ giày dép hộp nhựa đựng đồ', keywords: ['thùng rác', 'kệ giày dép', 'hộp nhựa'] },
    { value: 'tranh treo tường cây cảnh nhỏ', keywords: ['tranh treo tường', 'cây cảnh'] },
    { value: 'đồng hồ treo đèn ngủ', keywords: ['đồng hồ treo', 'đèn ngủ'] },
    { value: 'kệ treo tường giá đỡ điện thoại laptop', keywords: ['kệ treo tường', 'giá đỡ điện thoại', 'giá đỡ laptop'] },
    { value: 'thảm móc treo phụ kiện decor', keywords: ['móc treo', 'decor', 'đồ trang trí'] },
    { value: 'khác', keywords: [] }
  ],
  'Khác': [
    { value: 'sản phẩm khác', keywords: [] }
  ]
}

const CATEGORY_EN_TO_VI = {
  Electronics: 'Điện tử',
  Books: 'Sách',
  Furniture: 'Nội thất',
  Clothing: 'Quần áo',
  Stationery: 'Văn phòng phẩm',
  Sports: 'Thể thao',
  Other: 'Khác'
}

const normalizeText = (value) => String(value || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd')
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const classifyProductSubcategory = ({ category, title, description, tags }) => {
  const vietnameseCategory = CATEGORY_EN_TO_VI[category] || category
  const options = PRODUCT_SUBCATEGORIES[vietnameseCategory] || PRODUCT_SUBCATEGORIES['Khác']
  const haystack = normalizeText([
    title,
    description,
    Array.isArray(tags) ? tags.join(' ') : tags
  ].join(' '))

  let bestOption = null
  let bestScore = 0
  for (const option of options) {
    if (!option.keywords.length) continue

    let score = 0
    for (const keyword of option.keywords) {
      const normalizedKeyword = normalizeText(keyword)
      if (normalizedKeyword.includes(' ')) {
        if (` ${haystack} `.includes(` ${normalizedKeyword} `)) {
          score += normalizedKeyword.length * 2
        }
      } else if (` ${haystack} `.includes(` ${normalizedKeyword} `)) {
        score += normalizedKeyword.length
      }
    }

    if (score > bestScore) {
      bestOption = option
      bestScore = score
    }
  }

  return bestOption?.value || options[options.length - 1].value
}

module.exports = {
  PRODUCT_SUBCATEGORIES,
  classifyProductSubcategory
}
