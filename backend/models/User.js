const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Vui lòng nhập tên của bạn'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Vui lòng nhập email'],
    unique: true,
    lowercase: true,
    trim: true,
  },
  phone: {
    type: String,
    // [GOOGLE] chỉ bắt buộc khi không đăng nhập bằng Google
    required: [
      function () { return !this.googleId; },
      'Vui lòng nhập số điện thoại'
    ],
    unique: true,
    sparse: true, // [GOOGLE] cho phép nhiều user Google chưa có phone
    trim: true
  },
  password: {
    type: String,
    // [GOOGLE] chỉ bắt buộc khi không đăng nhập bằng Google
    required: [
      function () { return !this.googleId; },
      'Vui lòng nhập mật khẩu'
    ],
    minlength: 6,
    select: false
  },
  // [GOOGLE] thêm mới
  googleId: {
    type: String,
    unique: true,
    sparse: true
  },
  // [GOOGLE] thêm mới
  authProvider: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  address: {
    type: String,
    trim: true
  },
  avatar: {
    type: String,
    default: ''
  },
  // Khu vực của người dùng (xem config/schools.js): tỉnh/thành phố và (tuỳ chọn) trường đại học
  provinceId: {
    type: String,
    default: 'hcm'
  },
  schoolId: {
    type: String,
    default: 'nlu'
  },
  studentId: {
    type: String,
    trim: true,
    sparse: true, // Allows null values to be unique
    default: null
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  isAdmin: {
    type: Boolean,
    default: false
  },
  isSuperAdmin: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },
  verificationToken: String,
  verificationCode: String,
  verificationCodeExpire: Date,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  favorites: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  }],
  rating: {
    average: {
      type: Number,
      default: 0
    },
    count: {
      type: Number,
      default: 0
    }
  },
  isOnline: {
    type: Boolean,
    default: false
  },
  lastSeen: {
    type: Date,
    default: Date.now
  },
  followers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  following: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  bio: {
    type: String,
    trim: true,
    maxlength: 300
  },
  coverPhoto: {
    type: String,
    default: ''
  },
  website: {
    type: String,
    trim: true
  },
  nickname: {
    type: String,
    trim: true,
    sparse: true
  },
  followerCount: {
    type: Number,
    default: 0
  },
  followingCount: {
    type: Number,
    default: 0
  },
  postCount: {
    type: Number,
    default: 0
  },
  // --- Shipper ---
  isShipper: {
    type: Boolean,
    default: false
  },
  shipperStatus: {
    type: String,
    enum: ['none', 'pending', 'approved', 'rejected', 'suspended'],
    default: 'none'
  },
  shipperInfo: {
    idCard: { type: String, trim: true },
    vehicleType: {
      type: String,
      enum: ['motorbike', 'bicycle', 'walking', 'car'],
      default: 'motorbike'
    },
    operatingArea: { type: String, trim: true },
    bio: { type: String, trim: true },
    appliedAt: { type: Date },
    bankAccount: {
      bankName: { type: String, trim: true },
      accountNumber: { type: String, trim: true },
      accountHolder: { type: String, trim: true },
      qrCodeImage: { type: String }
    }
  },
  // Thẻ VIP: còn hạn thì hiện huy hiệu "Shop VIP" trên mọi tin của người bán
  vipSellerUntil: { type: Date, default: null }
}, {
  timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    return next();
  }
  try {
    this.password = await bcrypt.hash(this.password, 10);
    next();
  } catch (err) {
    next(err);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(enteredPassword) {
  if (!this.password) return false; // [GOOGLE] user Google chưa có mật khẩu
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);