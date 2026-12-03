import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import api from '../../utils/api'

const STORAGE_KEY = 'nola2hand_area_v2'

// Khu vực đang xem: ưu tiên trường > tỉnh > miền > cả nước (tất cả null)
const EMPTY = { region: null, province: null, school: null, nearby: false }

const loadSaved = () => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (v && typeof v === 'object') {
      return {
        region: v.region || null,
        province: v.province || null,
        school: v.school || null,
        nearby: !!v.nearby
      }
    }
  } catch (_) { /* bỏ qua */ }
  return null
}
const persist = (selected) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(selected)) } catch (_) { /* bỏ qua */ }
}

const saved = loadSaved()

const initialState = {
  schools: [],       // trường đại học (kèm provinceId, trường lân cận, số bài)
  provinces: [],     // 34 tỉnh/thành phố (kèm miền, tên cũ, số bài)
  regions: [],       // 3 miền
  clusters: [],
  loading: false,
  loaded: false,
  error: null,
  selected: saved || EMPTY,
  hasChoice: !!saved // người dùng đã tự chọn (lưu trong trình duyệt)
}

export const fetchSchools = createAsyncThunk(
    'school/fetchSchools',
    async (_, { rejectWithValue }) => {
      try {
        const res = await api.get('/schools')
        return res.data
      } catch (error) {
        return rejectWithValue(error.response?.data?.message || 'Không thể tải danh sách khu vực')
      }
    },
    { condition: (_, { getState }) => !getState().school.loaded && !getState().school.loading }
)

// Chuẩn hóa lựa chọn: chọn trường thì tỉnh theo trường; chọn tỉnh thì bỏ miền; nearby chỉ có nghĩa khi chọn trường
const normalize = (state, p) => {
  let { region = null, province = null, school = null, nearby = false } = p
  if (school) {
    const s = state.schools.find((x) => x.id === school)
    province = s ? s.provinceId : province
    region = null
  } else {
    nearby = false
    if (province) region = null
  }
  return { region, province, school, nearby: !!nearby }
}

const schoolSlice = createSlice({
  name: 'school',
  initialState,
  reducers: {
    // Người dùng chủ động chọn khu vực. setArea({}) = cả nước.
    setArea: (state, action) => {
      state.selected = normalize(state, action.payload || {})
      state.hasChoice = true
      persist(state.selected)
    },
    // Mặc định theo tỉnh/thành phố của người dùng (chỉ khi họ chưa tự chọn lần nào)
    setDefaultArea: (state, action) => {
      if (!state.hasChoice) {
        state.selected = { ...EMPTY, province: action.payload || 'hcm' }
      }
    }
  },
  extraReducers: (builder) => {
    builder
        .addCase(fetchSchools.pending, (state) => { state.loading = true })
        .addCase(fetchSchools.fulfilled, (state, action) => {
          state.loading = false
          state.loaded = true
          state.schools = action.payload.schools || action.payload.data || []
          state.provinces = action.payload.provinces || []
          state.regions = action.payload.regions || []
          state.clusters = action.payload.clusters || []
        })
        .addCase(fetchSchools.rejected, (state, action) => {
          state.loading = false
          state.error = action.payload
        })
  }
})

export const { setArea, setDefaultArea } = schoolSlice.actions
export default schoolSlice.reducer