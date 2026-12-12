const BASE_COLUMNS = [
    { key: 'hoTen', label: 'Họ và tên', category: 'Thông tin Hành chính' },
    { key: 'tuoi', label: 'Tuổi', category: 'Thông tin Hành chính' },
    { key: 'gioiTinh', label: 'Giới tính', category: 'Thông tin Hành chính' }
];

const CATEGORY_ORDER = [
    "Thông tin Hành chính",
    "Xét nghiệm huyết học",
    "Xét nghiệm hóa sinh",
    "Xét nghiệm miễn dịch",
    "Xét nghiệm Vi sinh",
    "Xét nghiệm nước tiểu",
    "Xét nghiệm đông máu",
    "Xét nghiệm khác",
    "Kết quả chuyên khoa",
    "Kết quả chẩn đoán hình ảnh",
    "Kết quả nội soi"
];

function getCategoryOrderIndex(catName) {
    const normalized = (catName || '').toLowerCase().trim();
    const idx = CATEGORY_ORDER.findIndex(c => c.toLowerCase() === normalized);
    return idx === -1 ? 99 : idx;
}

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyCGjF5HdZ4-UQcjSoT2Qqou8rkGAAYVgY0",
    authDomain: "trichxuatcls.firebaseapp.com",
    databaseURL: "https://trichxuatcls-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "trichxuatcls",
    storageBucket: "trichxuatcls.firebasestorage.app",
    messagingSenderId: "106071797365",
    appId: "1:106071797365:web:fffbfe5b2a02bc9107923c"
};

const SHARED_HISTORY_PATH = 'history/shared';
const SHARED_HISTORY_DELETED_PATH = 'history/shared_deleted';

const state = {
    dynamicTestCols: [],
    activeColumns: JSON.parse(localStorage.getItem('vox_all_active_columns')) || [],
    currentData: [],
	searchKeyword: '',
    pendingDeleteHistoryId: null,
    previewHistoryId: null,
    firebaseDb: null,
    firebaseInitState: 'idle',
    firebaseSaveTimer: null,
    localSaveTimer: null,
    sharedHistoryListener: null,
	sharedHistoryDeletedListener: null,
    sortCol: null,
    sortDir: 'asc',
    tableTheme: localStorage.getItem('vox_table_theme') || 'default',
    customColumnOrder: JSON.parse(localStorage.getItem('vox_custom_column_order')) || [],
    customColumns: JSON.parse(localStorage.getItem('vox_custom_columns')) || []
};
// Cấu hình Regex động (Có thể lưu vào localStorage)
const DEFAULT_REGEX_CONFIG = {
    testLine: "((?:\\+\\/-|\\+|\\-)(?:\\s*(?:neg|norm|[\\d.,]+[A-Za-z%\\/\\^0-9]*))?|[\\d.,]+[A-Za-z%\\/\\^0-9]*|Âm\\s*tính|Dương\\s*tính|neg|norm(?:\\s*[\\d.,]+[A-Za-z%\\/\\^0-9]*)?|Bình\\s*thường|Không\\s*phát\\s*hiện|\\(\\+\\)|\\(-\\))",
    category: "^(Xét nghiệm\\s+(?:huyết học|Vi sinh|hóa sinh|nước tiểu|đông máu|miễn dịch).*)"
};

// Khởi tạo từ LocalStorage
// Cấu hình mặc định (Tự động sinh Regex từ các lựa chọn)
function getDefaultRegexConfig() {
    let cats = ["huyết học", "hóa sinh", "nước tiểu", "vi sinh", "đông máu", "miễn dịch"];
    let catRegex = `^(Xét nghiệm\\s+(?:${cats.join('|')}).*)`;
    let testLine = `((?:\\+\\/-|\\+|\\-)(?:\\s*(?:neg|norm|[\\d.,]+[A-Za-z%\\/\\^0-9]*))?|[\\d.,]+[A-Za-z%\\/\\^0-9]*|Âm\\s*tính|Dương\\s*tính|neg|norm(?:\\s*[\\d.,]+[A-Za-z%\\/\\^0-9]*)?|Bình\\s*thường|Không\\s*phát\\s*hiện|\\(\\+\\)|\\(\\-\\))`;
    return { 
        testLine: testLine, 
        category: catRegex, 
        rawCategories: cats.join(', '), 
        isNumber: true, isText: true, isSymbol: true 
    };
}

// Khởi tạo từ LocalStorage (Nếu có cấu hình cũ thì tự map lại)
let savedConfig = JSON.parse(localStorage.getItem('vox_regex_config'));
if (savedConfig && !savedConfig.rawCategories) {
    // Nếu là cấu hình cũ (chỉ có Regex, không có Checkbox) -> Reset về mặc định
    localStorage.removeItem('vox_regex_config');
    savedConfig = null;
}
state.regexConfig = savedConfig || getDefaultRegexConfig();
const ICON_STAR = `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
const ICON_CHECK_ALL = `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>`;
const ICON_TRASH = `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;

function encodeKey(k) {
    if (k === null || k === undefined) return 'k_';
    const s = String(k).replace(/\./g, '__DOT__').replace(/#/g, '__HASH__').replace(/\$/g, '__DOLLAR__').replace(/\//g, '__SLASH__').replace(/\[/g, '__LBRACKET__').replace(/\]/g, '__RBRACKET__');
    return 'k_' + s;
}

function decodeKey(k) {
    if (k === null || k === undefined) return k;
    let s = String(k);
    if (s.startsWith('k_')) s = s.slice(2);
    return s.replace(/__DOT__/g, '.').replace(/__HASH__/g, '#').replace(/__DOLLAR__/g, '$').replace(/__SLASH__/g, '/').replace(/__LBRACKET__/g, '[').replace(/__RBRACKET__/g, ']');
}

function sanitizeDataForFirebase(data) {
    if (!Array.isArray(data)) return [];
    return data.map(row => {
        const newRow = { hoTen: row.hoTen || '', tuoi: row.tuoi || '', gioiTinh: row.gioiTinh || '', tests: {}, testCategories: {}, testRefRanges: {} };
        if (row.tests) Object.keys(row.tests).forEach(k => { newRow.tests[encodeKey(k)] = row.tests[k]; });
        if (row.testCategories) Object.keys(row.testCategories).forEach(k => { newRow.testCategories[encodeKey(k)] = row.testCategories[k]; });
        if (row.testRefRanges) Object.keys(row.testRefRanges).forEach(k => { newRow.testRefRanges[encodeKey(k)] = row.testRefRanges[k]; });
        return newRow;
    });
}

function desanitizeDataFromFirebase(data) {
    let arr = data;
    if (!arr) return [];
    if (!Array.isArray(arr)) arr = Object.keys(arr).sort((a, b) => Number(a) - Number(b)).map(k => arr[k]);
    return arr.filter(r => r !== null && r !== undefined).map(row => {
        const newRow = { hoTen: row.hoTen || '', tuoi: row.tuoi || '', gioiTinh: row.gioiTinh || '', tests: {}, testCategories: {}, testRefRanges: {} };
        if (row.tests && typeof row.tests === 'object') Object.keys(row.tests).forEach(k => { newRow.tests[decodeKey(k)] = row.tests[k]; });
        if (row.testCategories && typeof row.testCategories === 'object') Object.keys(row.testCategories).forEach(k => { newRow.testCategories[decodeKey(k)] = row.testCategories[k]; });
        if (row.testRefRanges && typeof row.testRefRanges === 'object') Object.keys(row.testRefRanges).forEach(k => { newRow.testRefRanges[decodeKey(k)] = row.testRefRanges[k]; });
        return newRow;
    });
}

/** Firebase lưu array dạng object {0:'a',1:'b'} — chuẩn hoá về mảng JS. */
function firebaseArrayToArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'object') {
        return Object.keys(val).sort((a, b) => Number(a) - Number(b)).map(k => val[k]);
    }
    return [];
}

function getDeviceId() {
    let id = localStorage.getItem('vox_device_id');
    if (!id) {
        id = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
        localStorage.setItem('vox_device_id', id);
    }
    return id;
}

function getAllColumns() {
    return [...BASE_COLUMNS, ...state.dynamicTestCols];
}

/** KHÔNG mutate state.customColumnOrder — dùng bản sao effectiveOrder. */
function getSortedActiveCols() {
    let allCols = getAllColumns();
    let activeCols = allCols.filter(c => state.activeColumns.includes(c.key));

    if (state.customColumnOrder && state.customColumnOrder.length > 0) {
        let effectiveOrder = [...state.customColumnOrder];
        activeCols.forEach(c => {
            if (!effectiveOrder.includes(c.key)) effectiveOrder.push(c.key);
        });
        activeCols.sort((a, b) =>
            effectiveOrder.indexOf(a.key) - effectiveOrder.indexOf(b.key)
        );
    } else {
        activeCols.sort((a, b) => {
            let catA = a.category || 'Thông tin Hành chính';
            let catB = b.category || 'Thông tin Hành chính';
            return getCategoryOrderIndex(catA) - getCategoryOrderIndex(catB);
        });
    }
    return activeCols;
}

/** Giữ nguyên logic gốc — subset tuyển chọn, KHÔNG đổi sang "chọn tất cả". */
function getDefaultColumns() {
    let defaults = [...BASE_COLUMNS.map(c => c.key)];
    state.dynamicTestCols.forEach(c => {
        let cat = (c.category || "").toLowerCase().trim();
        let label = (c.label || "").toLowerCase().trim();

        if (label.includes("amphetamin")) {
            defaults.push(c.key);
        }
        else if (cat.includes("hóa sinh") || cat.includes("miễn dịch") || cat.includes("vi sinh")) {
            defaults.push(c.key);
        }
        else if (cat.includes("huyết học")) {
            let targetLabels = ["số lượng hồng cầu", "huyết sắc tố", "số lượng tiểu cầu", "số lượng bạch cầu"];
            if (targetLabels.some(t => label.includes(t))) defaults.push(c.key);
        }
        else if (cat.includes("nước tiểu")) {
            if (label === "tỷ trọng" || label === "ph") defaults.push(c.key);
        }
    });
    return [...new Set(defaults)];
}

function getDotClass(catName) {
    const c = (catName || "").toLowerCase();
    if (c.includes("hành chính")) return "dot-hanh-chinh";
    if (c.includes("huyết học")) return "dot-huyet-hoc";
    if (c.includes("hóa sinh")) return "dot-hoa-sinh";
    if (c.includes("nước tiểu")) return "dot-nuoc-tieu";
    if (c.includes("vi sinh")) return "dot-vi-sinh";
    if (c.includes("đông máu") || c.includes("miễn dịch")) return "dot-dong-mau";
    if (c.includes("chuyên khoa")) return "dot-chuyen-khoa";
    if (c.includes("chẩn đoán hình ảnh")) return "dot-cdhinh-anh";
    if (c.includes("nội soi")) return "dot-noi-soi";
    return "dot-khac";
}

function formatCategoryName(name) {
    if (!name) return '';
    let clean = name.replace(/^(Xét nghiệm\s+)/i, '').trim();
    return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function getAllCategories() {
    let cats = ["Thông tin Hành chính"];
    state.dynamicTestCols.forEach(col => { if (!cats.includes(col.category)) cats.push(col.category); });
    cats.sort((a, b) => getCategoryOrderIndex(a) - getCategoryOrderIndex(b));
    return cats;
}

function rebuildDynamicColumns() {
    let testKeys = new Set();
    state.currentData.forEach(row => { if (row.tests) Object.keys(row.tests).forEach(k => testKeys.add(k)); });
    (state.customColumns || []).forEach(cc => { if (cc && cc.rawKey) testKeys.add(cc.rawKey); });

    state.dynamicTestCols = Array.from(testKeys).map(k => {
        const customDef = (state.customColumns || []).find(cc => cc.rawKey === k);
        let cat = customDef ? (customDef.category || "Xét nghiệm khác") : "Xét nghiệm khác";
        let sample = "-";
        let refLabel = "";

        for (let r of state.currentData) {
            if (r.testCategories && r.testCategories[k]) { cat = r.testCategories[k]; }
            if (r.tests && r.tests[k] && sample === "-") { sample = r.tests[k]; }

            if (r.testRefRanges && r.testRefRanges[k] && refLabel === "") {
                let ref = r.testRefRanges[k];
                if (ref.min !== null && ref.max !== null) refLabel = `(${ref.min} - ${ref.max})`;
                else if (ref.min !== null) refLabel = `(≥ ${ref.min})`;
                else if (ref.max !== null) refLabel = `(≤ ${ref.max})`;
            }
        }

        let displayLabel = k.replace(/^\[(?:CK|XQ|SA|NS)\]\s*/, '').trim() || k;
        let isLongText = Boolean(customDef && customDef.isLongText);

        if (k.startsWith('[CK]') || k.startsWith('[XQ]') || k.startsWith('[SA]') || k.startsWith('[NS]') || isLongText) {
            refLabel = "";
        }

        return {
            key: `test_${k}`,
            label: displayLabel,
            category: cat,
            sampleResult: sample,
            refLabel: refLabel,
            isCustom: !!customDef,
            isLongText: isLongText
        };
    });
}