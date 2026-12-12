window.toggleThemeMenu = toggleThemeMenu;

window.openGuideModal = function() {
    document.getElementById('guideModal').classList.add('active');
};

window.closeGuideModal = function(e) {
    if (e && e.target !== e.currentTarget) return;
    document.getElementById('guideModal').classList.remove('active');
};
// Hàm phụ trợ: Chuyển đổi cấu hình trực quan thành Regex
function buildRegexConfig(categoriesStr, isNumber, isText, isSymbol) {
    // 1. Tạo Regex cho Nhóm xét nghiệm
    let cats = categoriesStr.split(',').map(s => s.trim()).filter(s => s);
    let catRegex = cats.length > 0 ? `^(Xét nghiệm\\s+(?:${cats.join('|')}).*)` : `^(Xét nghiệm\\s+.*)`;

    // 2. Tạo Regex cho Kết quả
    let resultParts = [];
    if (isSymbol) resultParts.push("(?:\\+\\/-|\\+|\\-)|(?:\\+)|(?:\\-)|(?:\\(\\+\\))|(?:\\(\\-\\))");
    if (isNumber) resultParts.push("[\\d.,]+[A-Za-z%\\/\\^0-9]*");
    if (isText) resultParts.push("Âm\\s*tính|Dương\\s*tính|neg|norm|Bình\\s*thường|Không\\s*phát\\s*hiện|Positive|Negative");
    
    // Nếu không chọn gì, fallback về Regex mặc định để không bị lỗi
    let testLineRegex = resultParts.length > 0 ? `(${resultParts.join('|')})` : DEFAULT_REGEX_CONFIG.testLine;

    return { testLine: testLineRegex, category: catRegex, rawCategories: categoriesStr, isNumber, isText, isSymbol };
}

window.openRegexModal = () => {
    let cfg = state.regexConfig;
    // Hiển thị dữ liệu ra giao diện mới
    document.getElementById('cfgCategories').value = cfg.rawCategories || "huyết học, hóa sinh, nước tiểu, vi sinh, đông máu, miễn dịch";
    document.getElementById('cfgFormatNumber').checked = cfg.isNumber !== false;
    document.getElementById('cfgFormatText').checked = cfg.isText !== false;
    document.getElementById('cfgFormatSymbol').checked = cfg.isSymbol !== false;
    
    document.getElementById('regexModal').classList.add('active');
};

window.saveRegexConfig = () => {
    let categoriesStr = document.getElementById('cfgCategories').value.trim();
    let isNumber = document.getElementById('cfgFormatNumber').checked;
    let isText = document.getElementById('cfgFormatText').checked;
    let isSymbol = document.getElementById('cfgFormatSymbol').checked;
    
    if (!categoriesStr) return showToast("Vui lòng nhập ít nhất 1 nhóm xét nghiệm!", true);
    if (!isNumber && !isText && !isSymbol) return showToast("Vui lòng chọn ít nhất 1 định dạng kết quả!", true);
    
    // Build Regex tự động
    let newConfig = buildRegexConfig(categoriesStr, isNumber, isText, isSymbol);
    
    state.regexConfig = newConfig;
    localStorage.setItem('vox_regex_config', JSON.stringify(newConfig));
    document.getElementById('regexModal').classList.remove('active');
    showToast("Đã lưu cấu hình trích xuất!");
};

window.resetRegexConfig = () => {
    if (!confirm("Khôi phục cài đặt gốc? Cấu hình hiện tại sẽ bị xóa.")) return;
    localStorage.removeItem('vox_regex_config');
    
    // Khởi tạo lại mặc định
    state.regexConfig = buildRegexConfig("huyết học, hóa sinh, nước tiểu, vi sinh, đông máu, miễn dịch", true, true, true);
    
    // Hiển thị lại lên form
    document.getElementById('cfgCategories').value = "huyết học, hóa sinh, nước tiểu, vi sinh, đông máu, miễn dịch";
    document.getElementById('cfgFormatNumber').checked = true;
    document.getElementById('cfgFormatText').checked = true;
    document.getElementById('cfgFormatSymbol').checked = true;
    
    showToast("Đã khôi phục mặc định!");
};
window.setTableTheme = (theme) => {
    Array.from(document.body.classList).forEach(cls => {
        if (cls.startsWith('theme-')) document.body.classList.remove(cls);
    });

    if (theme !== 'default') {
        document.body.classList.add('theme-' + theme);
    }

    localStorage.setItem('vox_table_theme', theme);
    state.tableTheme = theme;

    document.querySelectorAll('#themeMenu .dropdown-item').forEach(el => {
        el.classList.toggle('active', el.dataset.theme === theme);
    });

    document.getElementById('themeMenu').classList.remove('show');

    if (typeof persistChanges === 'function') persistChanges(true);
};

// ================= DRAG & DROP COLUMN =================
let draggedColKey = null;
let isDraggingCol = false;

window.handleHeaderDragStart = (e, key) => {
    draggedColKey = key;
    isDraggingCol = true;
    e.dataTransfer.effectAllowed = 'move';
    e.currentTarget.style.opacity = '0.4';
};

window.handleHeaderDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
};

window.handleHeaderDragEnd = (e) => {
    e.currentTarget.style.opacity = '1';
    setTimeout(() => { isDraggingCol = false; }, 100);
};

/** Fix B: rebuild từ getSortedActiveCols() để luôn đầy đủ. */
window.handleHeaderDrop = (e, targetKey) => {
    e.preventDefault();
    e.currentTarget.style.opacity = '1';

    if (!draggedColKey || draggedColKey === targetKey) return;

    let order = getSortedActiveCols().map(c => c.key);

    [...state.customColumnOrder].forEach(k => {
        if (!order.includes(k)) order.push(k);
    });

    order = order.filter(k => k !== draggedColKey);
    let targetIdx = order.indexOf(targetKey);
    if (targetIdx === -1) order.push(draggedColKey);
    else order.splice(targetIdx, 0, draggedColKey);

    state.customColumnOrder = order;
    localStorage.setItem('vox_custom_column_order', JSON.stringify(order));

    draggedColKey = null;
    renderTable();
    persistChanges(true);
};
// ================= SẮP XẾP CỘT BẰNG NÚT / NHẬP SỐ =================
function commitTestColumnOrder(newActiveTestOrder) {
    const baseKeys = BASE_COLUMNS.map(c => c.key);
    const fullOrder = [...baseKeys, ...newActiveTestOrder];
    (state.customColumnOrder || []).forEach(k => {
        if (!fullOrder.includes(k)) fullOrder.push(k);
    });
    state.customColumnOrder = fullOrder;
    localStorage.setItem('vox_custom_column_order', JSON.stringify(fullOrder));
    renderTable();
    if (document.getElementById('columnDrawer')?.classList.contains('active')) {
        renderColumnDrawer();
    }
    persistChanges(true);
}

window.moveColumnStep = (colKey, delta) => {
    let activeTests = getSortedActiveCols().filter(c => c.key.startsWith('test_')).map(c => c.key);
    let idx = activeTests.indexOf(colKey);
    if (idx === -1) return;
    let newIdx = idx + delta;
    if (newIdx < 0 || newIdx >= activeTests.length) return;

    activeTests.splice(idx, 1);
    activeTests.splice(newIdx, 0, colKey);
    commitTestColumnOrder(activeTests);
};

window.moveColumnToPosition = (colKey, pos1Based) => {
    let activeTests = getSortedActiveCols().filter(c => c.key.startsWith('test_')).map(c => c.key);
    let idx = activeTests.indexOf(colKey);
    if (idx === -1) return;

    let targetNum = parseInt(pos1Based, 10);
    if (!Number.isFinite(targetNum)) { renderColumnDrawer(); return; }
    let targetIdx = Math.max(0, Math.min(activeTests.length - 1, targetNum - 1));
    if (targetIdx === idx) { renderColumnDrawer(); return; }

    activeTests.splice(idx, 1);
    activeTests.splice(targetIdx, 0, colKey);
    commitTestColumnOrder(activeTests);
};

window.resetColumnOrder = () => {
    state.customColumnOrder = [];
    localStorage.removeItem('vox_custom_column_order');
    renderTable();
    renderColumnDrawer();
    persistChanges(true);
    showToast("Đã đặt lại thứ tự cột về mặc định!");
};

// ================= THÊM / XÓA CỘT CHỜ KẾT QUẢ TRẢ SAU =================
window.toggleAddPendingColBox = (forceState) => {
    const modal = document.getElementById('pendingColModal');
    if (!modal) return;
    const willShow = typeof forceState === 'boolean' ? forceState : !modal.classList.contains('active');
    modal.classList.toggle('active', willShow);
    if (willShow) {
        const input = document.getElementById('pendingColName');
        if (input) {
            input.value = '';
            setTimeout(() => input.focus(), 50);
        }
    }
};

window.closePendingColModal = (e) => {
    if (e && e.target !== e.currentTarget) return;
    window.toggleAddPendingColBox(false);
};

window.onPendingCategoryChange = (cat) => {
    const cb = document.getElementById('pendingColLongText');
    if (!cb) return;
    const isExamCat = /chuyên khoa|chẩn đoán hình ảnh|nội soi/i.test(cat || '');
    cb.checked = isExamCat;
};

window.addPendingColumns = () => {
    const nameInput = document.getElementById('pendingColName');
    const catSelect = document.getElementById('pendingColCategory');
    const posSelect = document.getElementById('pendingColPosition');
    const longTextCb = document.getElementById('pendingColLongText');

    const rawInput = (nameInput?.value || '').trim();
    if (!rawInput) return showToast("Vui lòng nhập tên cột chờ!", true);

    const names = rawInput.split(',').map(s => s.replace(/['"]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (names.length === 0) return showToast("Tên cột không hợp lệ!", true);

    const category = catSelect ? catSelect.value : 'Xét nghiệm khác';
    const position = posSelect ? posSelect.value : 'end';
    const isLongText = Boolean(longTextCb && longTextCb.checked);

    if (!Array.isArray(state.customColumns)) state.customColumns = [];
    const existingAll = getAllColumns();
    const addedKeys = [];
    let reactivatedCount = 0;

    names.forEach(name => {
        const dup = existingAll.find(c =>
            c.label.toLowerCase() === name.toLowerCase() ||
            c.key.replace(/^test_/, '').toLowerCase() === name.toLowerCase()
        );
        if (dup) {
            if (!state.activeColumns.includes(dup.key)) {
                state.activeColumns.push(dup.key);
                reactivatedCount++;
            }
            return;
        }
        state.customColumns.push({ rawKey: name, label: name, category, isLongText });
        const fullKey = `test_${name}`;
        if (!state.activeColumns.includes(fullKey)) state.activeColumns.push(fullKey);
        addedKeys.push(fullKey);
    });

    if (addedKeys.length === 0 && reactivatedCount === 0) {
        return showToast("Cột này đã tồn tại và đang hiển thị trên bảng!", true);
    }

    localStorage.setItem('vox_custom_columns', JSON.stringify(state.customColumns));
    localStorage.setItem('vox_all_active_columns', JSON.stringify(state.activeColumns));
    rebuildDynamicColumns();

    // Xử lý vị trí chèn nếu chọn đầu bảng hoặc đang có thứ tự tùy chỉnh
    if (addedKeys.length > 0 && (position === 'start' || state.customColumnOrder.length > 0)) {
        let activeTests = getSortedActiveCols()
            .filter(c => c.key.startsWith('test_') && !addedKeys.includes(c.key))
            .map(c => c.key);
        if (position === 'start') activeTests = [...addedKeys, ...activeTests];
        else activeTests = [...activeTests, ...addedKeys];

        const fullOrder = [...BASE_COLUMNS.map(c => c.key), ...activeTests];
        (state.customColumnOrder || []).forEach(k => { if (!fullOrder.includes(k)) fullOrder.push(k); });
        state.customColumnOrder = fullOrder;
        localStorage.setItem('vox_custom_column_order', JSON.stringify(fullOrder));
    }

    window.toggleAddPendingColBox(false);
    renderColumnDrawer();
    renderTable();
    persistChanges(true);

    if (addedKeys.length > 0) showToast(`Đã thêm ${addedKeys.length} cột chờ!`);
    else showToast(`Đã bật hiển thị lại ${reactivatedCount} cột có sẵn!`);
};

window.deleteCustomColumn = (colKey) => {
    const rawKey = colKey.replace(/^test_/, '');
    const hasFilledData = state.currentData.some(r => r.tests && r.tests[rawKey] && String(r.tests[rawKey]).trim() !== '');
    if (hasFilledData && !confirm(`Cột "${rawKey}" đã có dữ liệu nhập cho một số bệnh nhân.\nBạn có chắc chắn muốn xóa cột chờ này?`)) {
        return;
    }

    state.customColumns = (state.customColumns || []).filter(cc => cc.rawKey !== rawKey);
    state.activeColumns = state.activeColumns.filter(k => k !== colKey);
    state.customColumnOrder = (state.customColumnOrder || []).filter(k => k !== colKey);
    if (hasFilledData) {
        state.currentData.forEach(r => {
            if (r.tests) delete r.tests[rawKey];
            if (r.testCategories) delete r.testCategories[rawKey];
        });
    }

    localStorage.setItem('vox_custom_columns', JSON.stringify(state.customColumns));
    localStorage.setItem('vox_all_active_columns', JSON.stringify(state.activeColumns));
    localStorage.setItem('vox_custom_column_order', JSON.stringify(state.customColumnOrder));

    rebuildDynamicColumns();
    renderColumnDrawer();
    renderTable();
    persistChanges(true);
    showToast(`Đã xóa cột chờ "${rawKey}"!`);
};

window.handleCellFocus = (td) => {
    if (td && td.querySelector && td.querySelector('.empty-cell')) {
        td.innerText = '';
    }
};
window.handleSort = (colKey) => {
    if (isDraggingCol) return;

    if (state.sortCol === colKey) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
        state.sortCol = colKey;
        state.sortDir = 'asc';
    }

    state.currentData.sort((a, b) => {
        let getVal = (row) => {
            if (colKey.startsWith('test_')) {
                return row.tests[colKey.replace('test_', '')] || '';
            } else {
                return row[colKey] || '';
            }
        };

        let valA = getVal(a);
        let valB = getVal(b);

        let numA = parseFloat(valA);
        let numB = parseFloat(valB);

        if (!isNaN(numA) && !isNaN(numB)) {
            return state.sortDir === 'asc' ? numA - numB : numB - numA;
        }

        if (typeof valA === 'string' && typeof valB === 'string') {
            return state.sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return 0;
    });

    renderTable();
};

window.toggleDarkMode = toggleDarkMode;
window.toggleDensity = toggleDensity;
window.toggleHistoryDrawer = toggleHistoryDrawer;
window.toggleColumnDrawer = toggleColumnDrawer;
window.closeAllDrawers = closeAllDrawers;
window.toggleFileDrawer = toggleFileDrawer;
window.closePreview = closePreview;
window.copyTableData = copyTableData;
window.exportExcel = exportExcel;
window.renderColumnDrawer = renderColumnDrawer;
window.renderTable = renderTable;
window.showToast = showToast;

window.toggleSplitDropdown = function(e) {
    if (e) e.stopPropagation();
    const dropdown = document.getElementById('splitDropdown');
    dropdown.classList.toggle('show');
};

document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('splitDropdown');
    if (dropdown && dropdown.classList.contains('show')) {
        const splitBtn = dropdown.closest('.split-btn');
        if (splitBtn && !splitBtn.contains(e.target)) {
            dropdown.classList.remove('show');
        }
    }
});

window.updateData = (rowIndex, key, newValue) => {
    const trimmed = String(newValue || '').trim();
    if (trimmed === '-' || trimmed.toLowerCase() === 'chờ kq') newValue = '';
    if (key.startsWith('test_')) {
        let actualKey = key.replace('test_', '');
        if (!state.currentData[rowIndex].tests) state.currentData[rowIndex].tests = {};
        state.currentData[rowIndex].tests[actualKey] = newValue;
        const customDef = (state.customColumns || []).find(cc => cc.rawKey === actualKey);
        if (customDef && newValue) {
            if (!state.currentData[rowIndex].testCategories) state.currentData[rowIndex].testCategories = {};
            if (!state.currentData[rowIndex].testCategories[actualKey]) {
                state.currentData[rowIndex].testCategories[actualKey] = customDef.category || 'Xét nghiệm khác';
            }
        }
    } else state.currentData[rowIndex][key] = newValue;
    persistChanges(false);
};

/**
 * Feature C: Re-evaluate 1 cell khi user rời focus — cập nhật badge
 * abnormal/text-badge/empty hiển thị ngay, không cần re-render cả bảng.
 */
window.refreshCellAbnormal = function(td, rowIndex, colKey) {
    if (!colKey.startsWith('test_')) return;
    let actualKey = colKey.replace('test_', '');
    let colDef = state.dynamicTestCols.find(c => c.key === colKey);
    let isLongOrExam = /^\[(?:CK|XQ|SA|NS)\]/.test(actualKey) || Boolean(colDef && colDef.isLongText);
    let row = state.currentData[rowIndex];
    if (!row) return;

    let newVal = (td.innerText || '').trim();
    if (newVal === '-' || newVal.toLowerCase() === 'chờ kq') newVal = '';

    if (!row.tests) row.tests = {};
    row.tests[actualKey] = newVal;

    if (newVal === '') {
        td.innerHTML = (colDef && colDef.isCustom)
            ? '<span class="empty-cell pending-empty">Chờ KQ</span>'
            : '<span class="empty-cell">-</span>';
        persistChanges(false);
        return;
    }

    if (isLongOrExam) {
        persistChanges(false);
        return;
    }

    let lowerVal = newVal.toLowerCase();
    if (lowerVal.includes('dương tính') || lowerVal === 'positive' || lowerVal === '+') {
        td.innerHTML = `<span class="badge-danger">${newVal}</span>`;
        persistChanges(false);
        return;
    }
    if (lowerVal.includes('âm tính') || lowerVal === 'negative' || lowerVal === '-') {
        td.innerHTML = `<span class="badge-success">${newVal}</span>`;
        persistChanges(false);
        return;
    }

    let ref = row.testRefRanges && row.testRefRanges[actualKey];
		if (ref) {
			let numVal = parseFloat(newVal.replace(',', '.'));
			if (Number.isFinite(numVal)) {
				let isLow  = (ref.min !== null && ref.min !== undefined && numVal < ref.min);
				let isHigh = (ref.max !== null && ref.max !== undefined && numVal > ref.max);
				if (isLow || isHigh) {
					let rangeStr = (ref.min !== null && ref.max !== null)
						? `${ref.min} - ${ref.max}`
						: (ref.min !== null ? `≥ ${ref.min}` : `≤ ${ref.max}`);
					let suffix = isLow ? 'thấp' : 'cao';
					let cls    = isLow ? 'val-low' : 'val-high';
					td.innerHTML = `<span class="${cls}" title="Khoảng tham chiếu: ${rangeStr} (${suffix})">${newVal}</span>`;
					persistChanges(false);
					return;
				}
			}
		}

    td.innerText = newVal;
    persistChanges(false);
};

window.applyPreset = (presetType) => {
    if (presetType === 'clear') state.activeColumns = [];
    else if (presetType === 'all') state.activeColumns = getAllColumns().map(c => c.key);
    else if (presetType === 'default') state.activeColumns = getDefaultColumns();

    state.activeColumns = [...new Set(state.activeColumns)];
    localStorage.setItem('vox_all_active_columns', JSON.stringify(state.activeColumns));
    renderColumnDrawer();
    renderTable();
    scheduleFirebaseSync();
};

window.toggleColumn = (key, checkbox) => {
    if (checkbox.checked) { if (!state.activeColumns.includes(key)) state.activeColumns.push(key); }
    else state.activeColumns = state.activeColumns.filter(k => k !== key);
    localStorage.setItem('vox_all_active_columns', JSON.stringify(state.activeColumns));
    renderTable();
    scheduleFirebaseSync();

    const allCols = getAllColumns();
    document.getElementById('modalSelectedSummary').innerText = allCols.filter(c => state.activeColumns.includes(c.key)).length;
};

/** Fix A: clear với tombstone + xoá cloud ngay. */
window.clearCurrentWorkspace = () => {
    if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ dữ liệu hiện tại?")) return;

    state.currentData = [];
    state.dynamicTestCols = [];
    state.customColumnOrder = [];
    state.customColumns = [];
    state.sortCol = null;
    state.sortDir = 'asc';
    state.previewHistoryId = null;

    localStorage.removeItem('vox_custom_column_order');
    localStorage.removeItem('vox_custom_columns');
    localStorage.setItem('vox_current_data', '[]');
    // Tombstone: bản ghi cloud cũ hơn mốc này sẽ bị bỏ qua khi load
    localStorage.setItem('vox_last_cleared_at', String(Date.now()));

    document.getElementById('progressContainer').style.transform = 'translateY(-150%)';
    document.getElementById('statusPillBtn').style.display = 'none';
    document.getElementById('pdfFileInputHero').value = '';
    document.getElementById('pdfFileInputCompact').value = '';

    renderTable();
    persistChanges(true);
    clearWorkspaceOnCloud(); // Xoá cloud NGAY, huỷ timer debounce

    showToast("Đã làm mới bảng dữ liệu!");
};

/** Fix B: deep copy + lưu layout. */
window.saveToHistory = () => {
    if (state.currentData.length === 0) return showToast("Không có dữ liệu để lưu!", true);
    let history = JSON.parse(localStorage.getItem('vox_history')) || [];
    let newRecord = {
        id: Date.now(),
        time: new Date().toLocaleString('vi-VN'),
        count: state.currentData.length,
        data: JSON.parse(JSON.stringify(state.currentData)),
        customColumnOrder: [...state.customColumnOrder],
        activeColumns: [...state.activeColumns],
        customColumns: JSON.parse(JSON.stringify(state.customColumns || []))
    };
    history.unshift(newRecord);
    localStorage.setItem('vox_history', JSON.stringify(history));
    window.renderHistory();

	if (state.firebaseInitState === 'ready') {
		saveHistoryToFirebase(newRecord).then(() => {
			showToast(`Đã lưu và đồng bộ Cloud!`);
		}).catch((err) => {
			console.error('[Firebase] Lưu lịch sử lỗi:', err);
			showToast("Đã lưu local — Cloud từ chối (kiểm tra Rules)!", true);
		});
	} else if (state.firebaseInitState === 'error') {
		showToast("Đã lưu local — Firebase chưa kết nối được!", true);
	} else {
		showToast("Đã lưu local — Firebase đang khởi tạo, thử lại sau!");
	}
};

window.renderHistory = function() {
    const history = JSON.parse(localStorage.getItem('vox_history')) || [];
    const listEl = document.getElementById('historyList');

    if (history.length === 0) {
        listEl.innerHTML = `<div style="text-align:center; padding: 40px 0; color: var(--text-muted); font-size: 13px;">Chưa có lịch sử lưu trữ.</div>`;
        return;
    }

    const docIcon = `<svg class="svg-icon" style="color: var(--primary);" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>`;

    listEl.innerHTML = history.map(item => {
        const data = item.data || [];
        const count = item.count || data.length;
        const isConfirmingDelete = (state.pendingDeleteHistoryId === item.id);
        const visiblePatients = data.slice(0, 3);
        const remaining = count - visiblePatients.length;
        const patientChips = visiblePatients.map(p => `<span class="patient-chip">${p.hoTen || 'BN'}</span>`).join('') +
                             (remaining > 0 ? `<span class="patient-chip" style="background:var(--primary-light);color:var(--primary);">+${remaining}</span>` : '');

        return `
        <div class="history-item">
            <div class="history-meta">
                <div class="history-time" style="display:flex; align-items:center; gap:6px;">${docIcon} ${item.time}</div>
                <div class="history-count">${count} BN</div>
            </div>
            <div class="history-patients">${patientChips || '<span style="font-size:12px; color:var(--text-muted);">Không có dữ liệu</span>'}</div>
            <div class="history-actions">
                <button class="btn" onclick="window.previewHistory(${item.id})">Xem</button>
                <button class="btn" onclick="window.loadHistory(${item.id})">Khôi phục</button>
                ${isConfirmingDelete
                    ? `<button class="btn" style="background:var(--danger); color:#fff; border-color:var(--danger);" onclick="window.confirmDeleteHistory(${item.id})">Xác nhận xoá</button>`
                    : `<button class="btn btn-icon-only danger" style="width:28px; height:28px;" onclick="window.requestDeleteHistory(${item.id})"><svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>`
                }
            </div>
        </div>`;
    }).join('');
};

/** Fix B: khôi phục cả layout, ghi lại localStorage để F5 vẫn giữ. */
window.loadHistory = (id) => {
    let history = JSON.parse(localStorage.getItem('vox_history')) || [];
    let record = history.find(item => item.id === id);
    if (!record) return;

    state.currentData = JSON.parse(JSON.stringify(record.data || []));
    state.customColumns = Array.isArray(record.customColumns) ? JSON.parse(JSON.stringify(record.customColumns)) : [];
    localStorage.setItem('vox_custom_columns', JSON.stringify(state.customColumns));
    rebuildDynamicColumns();

    if (Array.isArray(record.customColumnOrder) && record.customColumnOrder.length > 0) {
        state.customColumnOrder = [...record.customColumnOrder];
    }
    if (Array.isArray(record.activeColumns) && record.activeColumns.length > 0) {
        state.activeColumns = [...record.activeColumns];
    } else if (state.activeColumns.length <= BASE_COLUMNS.length) {
        state.activeColumns = getDefaultColumns();
    }

    localStorage.setItem('vox_custom_column_order', JSON.stringify(state.customColumnOrder));
    localStorage.setItem('vox_all_active_columns', JSON.stringify(state.activeColumns));

    renderTable();
    closeAllDrawers();
    persistChanges(true);
    showToast("Đã khôi phục dữ liệu!");
};

window.requestDeleteHistory = (id) => {
    state.pendingDeleteHistoryId = id;
    window.renderHistory();
    setTimeout(() => {
        if (state.pendingDeleteHistoryId === id) {
            state.pendingDeleteHistoryId = null;
            window.renderHistory();
        }
    }, 3500);
};

window.confirmDeleteHistory = (id) => {
    state.pendingDeleteHistoryId = null;
    let history = JSON.parse(localStorage.getItem('vox_history')) || [];
    history = history.filter(item => item.id !== id);
    localStorage.setItem('vox_history', JSON.stringify(history));
    window.renderHistory();
    if (state.firebaseInitState === 'ready') {
        deleteHistoryFromFirebase(id).catch(err => console.error(err));
    }
};

window.previewHistory = (id) => {
    const history = JSON.parse(localStorage.getItem('vox_history')) || [];
    const record = history.find(item => item.id === id);
    if (!record) return showToast("Không tìm thấy!", true);

    state.previewHistoryId = id;
    document.getElementById('previewTime').innerText = record.time;
    const data = record.data || [];
    document.getElementById('previewCount').innerText = data.length;

    document.getElementById('previewTableBody').innerHTML = data.map((p, idx) => {
        const testsCount = Object.keys(p.tests || {}).length;
        return `<tr>
            <td style="text-align:center; color: var(--text-muted); font-family: 'JetBrains Mono', monospace;">${idx + 1}</td>
            <td style="font-weight: 500;">${p.hoTen || '-'}</td>
            <td style="text-align:center;">${p.tuoi || '-'}</td>
            <td style="text-align:center;">${p.gioiTinh || '-'}</td>
            <td style="text-align:center;"><span style="font-family: 'JetBrains Mono', monospace; color: var(--primary);">${testsCount}</span></td>
        </tr>`;
    }).join('');

    document.getElementById('previewModal').classList.add('active');
};

window.restoreFromPreview = () => {
    if (state.previewHistoryId) {
        const id = state.previewHistoryId;
        closePreview();
        window.loadHistory(id);
    }
};

document.addEventListener('DOMContentLoaded', () => {
    if (localStorage.getItem('vox_dark_mode') === 'true') { document.body.classList.add('dark-mode'); updateDarkModeIcon(true); }
    // Khôi phục mật độ hiển thị (3 cấp độ)
	window.currentDensity = parseInt(localStorage.getItem('vox_density_level')) || 0;
	if (window.currentDensity === 1) document.body.classList.add('compact-mode');
	else if (window.currentDensity === 2) document.body.classList.add('relaxed-mode');

    const savedTheme = localStorage.getItem('vox_table_theme') || 'default';
    window.setTableTheme(savedTheme);

    if (state.activeColumns.length === 0) state.activeColumns = BASE_COLUMNS.map(c => c.key);
    try {
        const savedData = JSON.parse(localStorage.getItem('vox_current_data') || '[]');
        if (Array.isArray(savedData) && savedData.length > 0) {
            state.currentData = savedData;
            rebuildDynamicColumns();
            if (!state.activeColumns || state.activeColumns.length === 0) state.activeColumns = getDefaultColumns();
        }
    } catch (e) {}

    renderTable();
    renderHistory();
    setupDragAndDrop();
    initFirebase();
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(registration => {
                console.log('Service Worker đã hoạt động! Scope:', registration.scope);
            })
            .catch(error => {
                console.error('Lỗi đăng ký Service Worker:', error);
            });
    });
}