/**
 * MODULE ĐỐI CHIẾU DANH MỤC KHÁM (.xlsx) VỚI KẾT QUẢ PDF ĐÃ TRÍCH XUẤT
 * Phụ thuộc: state (state.js), XLSX (xlsx-js-style), showToast (ui.js)
 */
(function () {
    const STORAGE_KEY = 'vox_reconcile_roster_v1';

    const recState = {
        roster: null,           // { fileName, uploadedAt, services: [{id, rawName, shortName, mode}], patients: [{stt, name, normName, ordered: {svcId: true}}] }
        activeTab: 'overview',  // 'overview' | 'matrix' | 'mapping'
        matrixFilter: 'all',    // 'all' | 'missing_rows' | 'missing_cols' | 'extra'
        showDoneList: false,
        confirmClear: false
    };

    // ================= 1. CHUẨN HÓA CHUỖI & TỪ ĐIỂN ÁNH XẠ =================

    function esc(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /** Bỏ dấu tiếng Việt, thường hóa, gom khoảng trắng */
    function normText(str) {
        if (!str) return '';
        return String(str)
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    /** Chuẩn hóa sâu để so mã/tên xét nghiệm (gộp ký tự nối, chuẩn hóa 2 -> hai) */
    function normCode(str) {
        return normText(str)
            .replace(/albunin/g, 'albumin')
            .replace(/ca\s*12\s*[-–]?\s*5/g, 'ca125')
            .replace(/ca\s*19\s*[-–]?\s*9/g, 'ca199')
            .replace(/ca\s*15\s*[-–]?\s*3/g, 'ca153')
            .replace(/x\s*[-–]?\s*quang/g, 'xquang')
            .replace(/ck\s*[-–]?\s*mb/g, 'ckmb')
            .replace(/cpk\s*[-–]?\s*mb/g, 'ckmb')
            .replace(/\b2\s+ben\b/g, 'hai ben')
            .replace(/[^\w\s+]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normName(str) {
        return normText(str).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    }

    /**
     * BỘ QUY TẮC ÁNH XẠ DỊCH VỤ EXCEL -> CHỈ SỐ TRONG PDF
     * - excelTest(nc): nhận diện tên cột dịch vụ trong Excel (đã qua normCode)
     * - defaultMode: 'normal' | 'skip' (không có phiếu KQ trên PDF) | 'external' (gửi ngoài/trả muộn)
     * - multiGroups: mảng các nhóm con bắt buộc phải có (dành cho 1 dịch vụ Excel -> nhiều chỉ số PDF)
     * - pdfTest(pkNorm, pkRaw): nhận diện key trong patient.tests
     */
    const SERVICE_RULES = [
        {
            id: 'kham_tong_quat',
            short: 'Khám TQ',
            defaultMode: 'skip',
            excelTest: nc => /kham\s*tong\s*quat|kham\s*noi\s*tong\s*hop|kham\s*the\s*luc/.test(nc),
            pdfTest: pk => /^\[ck\]/.test(pk) && /tong\s*quat|noi/.test(pk)
        },
        {
            id: 'thinprep',
            short: 'Thinprep',
            defaultMode: 'external',
            excelTest: nc => /thin\s*p?rep|thin\s*pep|pap\s*test|dich\s*am\s*dao/.test(nc),
            pdfTest: pk => /thin\s*p?rep|thin\s*pep|pap|am\s*dao/.test(pk)
        },
        {
            id: 'kham_mat',
            short: 'Khám Mắt',
            excelTest: nc => /kham.*mat/.test(nc),
            pdfTest: pk => /kham\s*mat/.test(pk)
        },
        {
            id: 'noi_soi_tmh',
            short: 'NS TMH',
            excelTest: nc => /noi\s*soi.*(tai\s*mui\s*hong|tmh)/.test(nc),
            pdfTest: pk => /noi\s*soi.*(tai\s*mui\s*hong|tmh)/.test(pk)
        },
        {
            id: 'sa_o_bung',
            short: 'SA Ổ bụng',
            excelTest: nc => /sieu\s*am.*(o\s*bung|bung)/.test(nc),
            pdfTest: pk => /sieu\s*am.*bung/.test(pk)
        },
        {
            id: 'sa_tu_cung',
            short: 'SA TC-PP',
            excelTest: nc => /sieu\s*am.*tu\s*cung/.test(nc),
            pdfTest: pk => /sieu\s*am.*tu\s*cung/.test(pk)
        },
        {
            id: 'sa_tuyen_giap',
            short: 'SA Giáp',
            excelTest: nc => /sieu\s*am.*tuyen\s*giap/.test(nc),
            pdfTest: pk => /sieu\s*am.*tuyen\s*giap/.test(pk)
        },
        {
            id: 'sa_tuyen_vu',
            short: 'SA Vú',
            excelTest: nc => /sieu\s*am.*tuyen\s*vu/.test(nc),
            pdfTest: pk => /sieu\s*am.*tuyen\s*vu/.test(pk)
        },
        {
            id: 'sa_tim',
            short: 'SA Tim',
            excelTest: nc => /sieu\s*am.*\btim\b/.test(nc),
            pdfTest: pk => /sieu\s*am.*\btim\b/.test(pk)
        },
        {
            id: 'xq_cstl',
            short: 'XQ CSTL',
            excelTest: nc => /xquang.*cot\s*song\s*that\s*lung/.test(nc),
            pdfTest: pk => /xquang.*cot\s*song\s*that\s*lung/.test(pk)
        },
        {
            id: 'xq_nguc',
            short: 'XQ Ngực',
            excelTest: nc => /xquang.*(nguc|tim\s*phoi|phoi)/.test(nc),
            pdfTest: pk => /xquang.*(nguc|tim\s*phoi|phoi)/.test(pk)
        },
        {
            id: 'clvt_so_nao',
            short: 'CLVT Sọ não',
            excelTest: nc => /(clvt|cat\s*lop|ct).*so\s*nao/.test(nc),
            pdfTest: pk => /(clvt|cat\s*lop|ct).*so\s*nao/.test(pk)
        },
        {
            id: 'tong_pt_mau',
            short: 'CTM (Huyết học)',
            excelTest: nc => /tong\s*phan\s*tich\s*te\s*bao\s*mau|cong\s*thuc\s*mau/.test(nc),
            multiGroups: [
                { label: 'Hồng cầu', test: pk => /so\s*luong\s*hong\s*cau|\brbc\b/.test(pk) || (/hong\s*cau/.test(pk) && !/the\s*tich|trung\s*binh|nong\s*do|phan\s*tan|rdw|mcv|mch|mchc/.test(pk)) },
                { label: 'Huyết sắc tố', test: pk => /huyet\s*sac\s*to|\bhgb\b|\bhb\b/.test(pk) && !/hba1c|trung\s*binh/.test(pk) },
                { label: 'Bạch cầu', test: pk => /so\s*luong\s*bach\s*cau|\bwbc\b/.test(pk) && !/lympho|mono|gr|trung\s*tinh/.test(pk) },
                { label: 'Tiểu cầu', test: pk => /so\s*luong\s*tieu\s*cau|\bplt\b/.test(pk) }
            ]
        },
        {
            id: 'dien_giai',
            short: 'Điện giải đồ',
            excelTest: nc => /dien\s*giai/.test(nc),
            multiGroups: [
                { label: 'Na+', test: (pk, raw) => /\bna\+?(\s|$)/i.test(raw) || /\bnatri\b/.test(pk) },
                { label: 'K+', test: (pk, raw) => /\bk\+?(\s|$)/i.test(raw) || /\bkali\b/.test(pk) },
                { label: 'Cl-', test: (pk, raw) => /\bcl-?(\s|$)/i.test(raw) || /\bclo\b/.test(pk) }
            ]
        },
        {
            id: 'nuoc_tieu',
            short: 'Nước tiểu',
            excelTest: nc => /tong\s*phan\s*tich\s*nuoc\s*tieu/.test(nc),
            pdfTest: (pk, raw, cat) => /nuoc\s*tieu/.test(normText(cat)) || /\bty\s*trong\b|\bph\b/.test(pk)
        },
        { id: 'hba1c', short: 'HbA1c', excelTest: nc => /\bhba1c\b/.test(nc), pdfTest: pk => /\bhba1c\b/.test(pk) },
        { id: 'glucose', short: 'Glucose', excelTest: nc => /\bglucose\b/.test(nc), pdfTest: pk => /\bglucose\b/.test(pk) },
        { id: 'ure', short: 'Urê', excelTest: nc => /\bure\b/.test(nc), pdfTest: pk => /\bure\b/.test(pk) },
        { id: 'creatinin', short: 'Creatinin', excelTest: nc => /\bcreatinin\b/.test(nc), pdfTest: pk => /\bcreatinin\b/.test(pk) },
        { id: 'ast', short: 'AST (GOT)', excelTest: nc => /\bast\b|\bsgot\b|\bgot\b/.test(nc), pdfTest: pk => /\bast\b|\bsgot\b|\bgot\b/.test(pk) },
        { id: 'alt', short: 'ALT (GPT)', excelTest: nc => /\balt\b|\bsgpt\b|\bgpt\b/.test(nc), pdfTest: pk => /\balt\b|\bsgpt\b|\bgpt\b/.test(pk) },
        { id: 'ggt', short: 'GGT', excelTest: nc => /\bggt\b/.test(nc), pdfTest: pk => /\bggt\b/.test(pk) },
        { id: 'albumin', short: 'Albumin', excelTest: nc => /\balbumin\b/.test(nc), pdfTest: pk => /\balbumin\b/.test(pk) },
        { id: 'cholesterol', short: 'Cholesterol', excelTest: nc => /\bcholesterol\b/.test(nc), pdfTest: pk => /\bcholesterol\b/.test(pk) },
        { id: 'triglycerid', short: 'Triglycerid', excelTest: nc => /\btriglycerid/.test(nc), pdfTest: pk => /\btriglycerid/.test(pk) },
        { id: 'acid_uric', short: 'Acid Uric', excelTest: nc => /acid\s*uric|\buric\b/.test(nc), pdfTest: pk => /acid\s*uric|\buric\b/.test(pk) },
        { id: 'tsh', short: 'TSH', excelTest: nc => /\btsh\b/.test(nc), pdfTest: pk => /\btsh\b/.test(pk) },
        { id: 't3', short: 'T3', excelTest: nc => /\bt3\b|tri\s*iodothyronine/.test(nc), pdfTest: pk => /\bt3\b|tri\s*iodothyronine/.test(pk) },
        { id: 't4', short: 'T4', excelTest: nc => /\bt4\b|thyroxine/.test(nc), pdfTest: pk => /\bt4\b|thyroxine/.test(pk) },
        { id: 'ckmb', short: 'CK-MB', excelTest: nc => /\bckmb\b|creatine\s*kinase/.test(nc), pdfTest: pk => /\bckmb\b/.test(pk) },
        { id: 'hbsag', short: 'HBsAg', excelTest: nc => /\bhbsag\b/.test(nc), pdfTest: pk => /\bhbsag\b/.test(pk) },
        { id: 'bili_tt', short: 'Bili trực tiếp', excelTest: nc => /bilirubin.*truc\s*tiep/.test(nc), pdfTest: pk => /bilirubin.*truc\s*tiep/.test(pk) },
        { id: 'bili_tp', short: 'Bili toàn phần', excelTest: nc => /bilirubin.*toan\s*phan/.test(nc), pdfTest: pk => /bilirubin.*toan\s*phan/.test(pk) },
        { id: 'sat', short: 'Sắt HT', excelTest: nc => /\bsat\b/.test(nc) && !/khong/.test(nc), pdfTest: pk => /\bsat\b/.test(pk) },
        { id: 'amylase', short: 'Amylase', excelTest: nc => /\bamylase\b/.test(nc), pdfTest: pk => /\bamylase\b/.test(pk) },
        { id: 'hp', short: 'HP', excelTest: nc => /vi\s*khuan\s*hp|\bh\s*pylori\b|\bhelicobacter\b|\bhp\b/.test(nc), pdfTest: pk => /helicobacter|pylori|\bhp\b/.test(pk) },
        { id: 'tg', short: 'Tg (Giáp)', excelTest: nc => /\btg\b|thyroglobulin/.test(nc) && !/triglycerid/.test(nc), pdfTest: pk => (/\btg\b|thyroglobulin/.test(pk)) && !/triglycerid/.test(pk) },
        { id: 'afp', short: 'AFP', excelTest: nc => /\bafp\b|fetoprotein/.test(nc), pdfTest: pk => /\bafp\b|fetoprotein/.test(pk) },
        { id: 'ca199', short: 'CA 19-9', excelTest: nc => /\bca199\b/.test(nc), pdfTest: pk => /\bca199\b|carbohydrate\s*antigen\s*19\s*9/.test(pk) },
        { id: 'ca153', short: 'CA 15-3', excelTest: nc => /\bca153\b/.test(nc), pdfTest: pk => /\bca153\b|cancer\s*antigen\s*15\s*3/.test(pk) },
        { id: 'ca125', short: 'CA 125', excelTest: nc => /\bca125\b/.test(nc), pdfTest: pk => /\bca125\b|cancer\s*antigen\s*125/.test(pk) },
        { id: 'cea', short: 'CEA', excelTest: nc => /\bcea\b|carcino\s*embryonic/.test(nc), pdfTest: pk => /\bcea\b|carcino\s*embryonic/.test(pk) }
    ];

    function findRuleForService(rawName) {
        const nc = normCode(rawName);
        return SERVICE_RULES.find(r => r.excelTest(nc)) || null;
    }

    function makeShortName(rawName, rule) {
        if (rule && rule.short) return rule.short;
        let clean = String(rawName || '')
            .replace(/\(.*?\)/g, '')
            .replace(/\[.*?\]/g, '')
            .replace(/^(Định lượng|Đo hoạt độ|Xét nghiệm|Chụp|Khám chuyên khoa)\s+/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        return clean.length > 22 ? clean.slice(0, 21) + '…' : (clean || rawName);
    }

    /** Fallback khớp mờ cho những dịch vụ mới chưa có trong từ điển */
    function fallbackMatchKey(rawServiceName, pkRaw) {
        const stopWords = new Set(['dinh', 'luong', 'do', 'hoat', 'xet', 'nghiem', 'mau', 'test', 'nhanh', 'chup', 'kham', 'chuyen', 'khoa', 'phat', 'hien', 'cac', 'benh', 'ly', 'danh', 'gia', 'khong', 'tiem', 'thuoc', 'can', 'quang', 'tu', 'day', 'toan', 'phan', 'co', 'ban']);
        const cleanSvc = normCode(rawServiceName.replace(/\(.*?\)|\[.*?\]/g, ' '));
        const cleanPdf = normCode(pkRaw.replace(/^\[(?:CK|XQ|SA|NS)\]\s*/i, '').replace(/\(.*?\)|\[.*?\]/g, ' '));
        if (!cleanSvc || !cleanPdf) return false;
        if (cleanPdf.includes(cleanSvc) || cleanSvc.includes(cleanPdf)) return true;

        const svcTokens = cleanSvc.split(' ').filter(t => t.length >= 2 && !stopWords.has(t));
        const pdfTokens = new Set(cleanPdf.split(' ').filter(t => t.length >= 2 && !stopWords.has(t)));
        if (svcTokens.length === 0) return false;
        const hits = svcTokens.filter(t => pdfTokens.has(t)).length;
        return hits / svcTokens.length >= 0.7;
    }

    /**
     * Kiểm tra 1 dịch vụ Excel trên 1 bệnh nhân PDF
     * Trả về: { status: 'ok' | 'partial' | 'missing', matchedKeys: [], missingParts: [], sampleVal: '' }
     */
    function evaluateServiceForPatient(service, patient) {
        const tests = (patient && patient.tests) || {};
        const cats = (patient && patient.testCategories) || {};
        const testEntries = Object.keys(tests)
            .filter(k => tests[k] !== null && tests[k] !== undefined && String(tests[k]).trim() !== '')
            .map(k => ({ raw: k, norm: normCode(k), val: String(tests[k]).trim(), cat: cats[k] || '' }));

        const rule = findRuleForService(service.rawName);

        // Trường hợp 1-nhiều (CTM, Điện giải đồ...)
        if (rule && rule.multiGroups) {
            const matchedKeys = [];
            const missingParts = [];
            const vals = [];
            rule.multiGroups.forEach(g => {
                const found = testEntries.find(e => g.test(e.norm, e.raw, e.cat));
                if (found) {
                    matchedKeys.push(found.raw);
                    vals.push(`${g.label}: ${found.val}`);
                } else {
                    missingParts.push(g.label);
                }
            });
            if (missingParts.length === 0) {
                return { status: 'ok', matchedKeys, missingParts: [], sampleVal: vals.join(' | ') };
            }
            if (matchedKeys.length > 0) {
                return { status: 'partial', matchedKeys, missingParts, sampleVal: `Có: ${vals.join(', ')} — Thiếu: ${missingParts.join(', ')}` };
            }
            return { status: 'missing', matchedKeys: [], missingParts, sampleVal: '' };
        }

        // Trường hợp 1-1 theo từ điển
        if (rule && rule.pdfTest) {
            const found = testEntries.find(e => rule.pdfTest(e.norm, e.raw, e.cat));
            if (found) {
                return { status: 'ok', matchedKeys: [found.raw], missingParts: [], sampleVal: found.val };
            }
            return { status: 'missing', matchedKeys: [], missingParts: [], sampleVal: '' };
        }

        // Fallback mờ
        const found = testEntries.find(e => fallbackMatchKey(service.rawName, e.raw));
        if (found) {
            return { status: 'ok', matchedKeys: [found.raw], missingParts: [], sampleVal: found.val };
        }
        return { status: 'missing', matchedKeys: [], missingParts: [], sampleVal: '' };
    }

    // ================= 2. ĐỌC FILE EXCEL DANH MỤC =================

    function isOrderedCell(val) {
        if (val === null || val === undefined || val === '') return false;
        if (typeof val === 'number') return Number.isFinite(val) && val > 0;
        const s = String(val).trim();
        if (!s) return false;
        if (/^(x|✓|✔|v|có|co|yes|true|\+)$/i.test(s)) return true;
        const cleanedNum = Number(s.replace(/[.,\s]/g, ''));
        if (Number.isFinite(cleanedNum) && cleanedNum > 0) return true;
        return false;
    }

    function parseRosterWorkbook(arrayBuffer, fileName) {
        const wb = XLSX.read(arrayBuffer, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

        // Tìm dòng header chứa cột "Họ và tên"
        let headerRowIdx = -1;
        let nameColIdx = -1;
        let sttColIdx = -1;

        for (let r = 0; r < Math.min(rows.length, 20); r++) {
            const row = rows[r] || [];
            for (let c = 0; c < row.length; c++) {
                const nt = normText(row[c]);
                if (nt === 'ho va ten' || nt === 'ho ten' || nt === 'ho ten nguoi benh' || nt === 'ten benh nhan') {
                    headerRowIdx = r;
                    nameColIdx = c;
                    break;
                }
            }
            if (headerRowIdx !== -1) {
                for (let c = 0; c < row.length; c++) {
                    if (normText(row[c]) === 'stt') { sttColIdx = c; break; }
                }
                break;
            }
        }

        if (headerRowIdx === -1 || nameColIdx === -1) {
            throw new Error('Không tìm thấy cột "Họ và tên" trong file Excel!');
        }

        const headerRow = rows[headerRowIdx];
        const ignoreHeaderRe = /^(stt|ho va ten|ho ten|ngay sinh|nam sinh|tuoi|gioi tinh|dia chi|don vi|phong ban|bo phan|sdt|so dien thoai|cccd|cmnd|tong|tong cong|tong tien|thanh tien|ghi chu|ky nhan)$/i;

        // Lấy danh sách cột dịch vụ
        const services = [];
        for (let c = 0; c < headerRow.length; c++) {
            if (c === nameColIdx || c === sttColIdx) continue;
            const raw = headerRow[c] !== null && headerRow[c] !== undefined ? String(headerRow[c]).replace(/\s+/g, ' ').trim() : '';
            if (!raw) continue;
            if (ignoreHeaderRe.test(normText(raw))) continue;
            if (/^\d+$/.test(raw)) continue;

            const rule = findRuleForService(raw);
            services.push({
                id: `svc_${c}`,
                colIdx: c,
                rawName: raw,
                shortName: makeShortName(raw, rule),
                mode: rule && rule.defaultMode ? rule.defaultMode : 'normal'
            });
        }

        if (services.length === 0) {
            throw new Error('Không tìm thấy cột dịch vụ nào trong file Excel!');
        }

        // Đọc danh sách bệnh nhân
        const patients = [];
        const skipNameRe = /^(tong|cong|tong cong|don gia|ghi chu|nguoi lap|truong khoa|giam doc|ho va ten)/i;

        for (let r = headerRowIdx + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const rawName = row[nameColIdx] !== null && row[nameColIdx] !== undefined ? String(row[nameColIdx]).replace(/\s+/g, ' ').trim() : '';
            if (!rawName || /^\d+$/.test(rawName) || skipNameRe.test(normText(rawName))) continue;

            const ordered = {};
            let orderedCount = 0;
            services.forEach(svc => {
                if (isOrderedCell(row[svc.colIdx])) {
                    ordered[svc.id] = true;
                    orderedCount++;
                }
            });

            patients.push({
                stt: (sttColIdx !== -1 && row[sttColIdx] !== null && row[sttColIdx] !== '') ? String(row[sttColIdx]).trim() : String(patients.length + 1),
                name: rawName,
                normName: normName(rawName),
                ordered,
                orderedCount
            });
        }

        if (patients.length === 0) {
            throw new Error('Không đọc được danh sách bệnh nhân nào từ file Excel!');
        }

        return {
            fileName,
            sheetName,
            uploadedAt: new Date().toLocaleString('vi-VN'),
            services,
            patients
        };
    }

    // ================= 3. TÍNH TOÁN ĐỐI CHIẾU =================

    function computeReconciliation() {
        if (!recState.roster) return null;

        const roster = recState.roster;
        const pdfMap = new Map();
        (state.currentData || []).forEach((p, idx) => {
            const nn = normName(p.hoTen || '');
            if (nn) pdfMap.set(nn, { patient: p, index: idx });
        });

        const matchedPdfNames = new Set();
        const rows = [];
        let doneCount = 0;
        let partialCount = 0;
        let noPdfCount = 0;
        let extraRowsCount = 0;

        roster.patients.forEach(rp => {
            const found = pdfMap.get(rp.normName);
            const pdfPatient = found ? found.patient : null;
            if (found) matchedPdfNames.add(rp.normName);

            const cells = {};
            const missingList = [];
            const partialList = [];
            const externalList = [];
            const extraList = [];
            let requiredCount = 0;
            let completedCount = 0;

            roster.services.forEach(svc => {
                const isOrdered = !!rp.ordered[svc.id];

                if (svc.mode === 'skip') {
                    cells[svc.id] = { state: isOrdered ? 'skipped' : 'none', detail: 'Đã bỏ qua (không có phiếu KQ trong PDF)' };
                    return;
                }

                if (!pdfPatient) {
                    if (isOrdered) {
                        if (svc.mode === 'external') {
                            cells[svc.id] = { state: 'no_pdf', detail: 'Chưa có PDF (gửi ngoài)' };
                        } else {
                            requiredCount++;
                            cells[svc.id] = { state: 'no_pdf', detail: 'Chưa có PDF' };
                        }
                    } else {
                        cells[svc.id] = { state: 'none', detail: '' };
                    }
                    return;
                }

                const evalRes = evaluateServiceForPatient(svc, pdfPatient);

                if (isOrdered) {
                    if (svc.mode === 'external') {
                        if (evalRes.status === 'ok') {
                            cells[svc.id] = { state: 'ok', detail: evalRes.sampleVal, matchedKeys: evalRes.matchedKeys };
                        } else {
                            externalList.push(svc);
                            cells[svc.id] = { state: 'external', detail: 'Chờ KQ gửi ngoài' };
                        }
                    } else {
                        requiredCount++;
                        if (evalRes.status === 'ok') {
                            completedCount++;
                            cells[svc.id] = { state: 'ok', detail: evalRes.sampleVal, matchedKeys: evalRes.matchedKeys };
                        } else if (evalRes.status === 'partial') {
                            partialList.push({ svc, missingParts: evalRes.missingParts });
                            cells[svc.id] = { state: 'partial', detail: evalRes.sampleVal, missingParts: evalRes.missingParts };
                        } else {
                            missingList.push(svc);
                            cells[svc.id] = { state: 'missing', detail: 'Thiếu kết quả' };
                        }
                    }
                } else {
                    if (evalRes.status === 'ok') {
                        extraList.push({ svc, val: evalRes.sampleVal });
                        cells[svc.id] = { state: 'extra', detail: `Ngoài danh mục: ${evalRes.sampleVal}` };
                    } else {
                        cells[svc.id] = { state: 'none', detail: '' };
                    }
                }
            });

            let rowStatus = 'done';
            if (!pdfPatient) {
                rowStatus = 'no_pdf';
                noPdfCount++;
            } else if (missingList.length > 0 || partialList.length > 0) {
                rowStatus = 'missing';
                partialCount++;
            } else {
                rowStatus = 'done';
                doneCount++;
            }
            if (extraList.length > 0) extraRowsCount++;

            rows.push({
                rosterPatient: rp,
                pdfPatient,
                rowStatus,
                requiredCount,
                completedCount,
                missingList,
                partialList,
                externalList,
                extraList,
                cells
            });
        });

        // Bệnh nhân có trong PDF nhưng không có trong Excel (lệch tên / ngoài danh sách)
        const unmatchedPdfPatients = (state.currentData || []).filter(p => {
            const nn = normName(p.hoTen || '');
            return !nn || !matchedPdfNames.has(nn);
        });

        // Tổng hợp số lượng thiếu theo từng dịch vụ (để lọc cột thiếu)
        const serviceStats = {};
        roster.services.forEach(svc => {
            let ordered = 0, ok = 0, missing = 0, extra = 0;
            rows.forEach(r => {
                const c = r.cells[svc.id];
                if (r.rosterPatient.ordered[svc.id]) ordered++;
                if (c.state === 'ok') ok++;
                if (c.state === 'missing' || c.state === 'partial') missing++;
                if (c.state === 'extra') extra++;
            });
            serviceStats[svc.id] = { ordered, ok, missing, extra };
        });

        return {
            roster,
            rows,
            unmatchedPdfPatients,
            serviceStats,
            summary: {
                total: roster.patients.length,
                done: doneCount,
                missing: partialCount,
                noPdf: noPdfCount,
                unmatchedPdf: unmatchedPdfPatients.length,
                extraRows: extraRowsCount
            }
        };
    }

    // ================= 4. RENDER GIAO DIỆN MODAL =================

    function saveRosterToStorage() {
        try {
            if (recState.roster) localStorage.setItem(STORAGE_KEY, JSON.stringify(recState.roster));
            else localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
    }

    function loadRosterFromStorage() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) recState.roster = JSON.parse(raw);
        } catch (e) {
            recState.roster = null;
        }
    }

    function renderModal() {
        const body = document.getElementById('reconcileBody');
        const meta = document.getElementById('reconcileHeaderMeta');
        const footerActions = document.getElementById('reconcileFooterActions');
        const tabsWrap = document.getElementById('reconcileTabsWrap');
        if (!body) return;

        if (!recState.roster) {
            if (meta) meta.innerHTML = '';
            if (tabsWrap) tabsWrap.style.display = 'none';
            if (footerActions) footerActions.style.display = 'none';
            body.innerHTML = `
                <div class="rec-upload-box" onclick="document.getElementById('reconcileFileInput').click()">
                    <div class="upload-icon-wrap" style="margin-bottom: 14px;">
                        <svg class="svg-icon svg-icon-lg" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="12" y1="18" x2="12" y2="12"></line><polyline points="9 15 12 12 15 15"></polyline></svg>
                    </div>
                    <div style="font-size: 16px; font-weight: 600; color: var(--text-main); margin-bottom: 6px;">Tải lên file Danh mục khám (.xlsx)</div>
                    <div style="font-size: 13px; color: var(--text-muted); max-width: 460px; margin: 0 auto;">
                        Hệ thống tự nhận diện cột <b>Họ và tên</b> cùng các cột dịch vụ đã đăng ký (ô có đơn giá &gt; 0 hoặc đánh dấu <b>x</b>), sau đó đối chiếu trực tiếp với bảng PDF hiện tại.
                    </div>
                </div>
            `;
            return;
        }

        const result = computeReconciliation();
        if (tabsWrap) tabsWrap.style.display = 'flex';
        if (footerActions) footerActions.style.display = 'flex';

        if (meta) {
            meta.innerHTML = `
                <span class="rec-file-badge" title="Nạp lúc ${esc(recState.roster.uploadedAt)}">
                    ${esc(recState.roster.fileName)} · <b>${recState.roster.patients.length} BN</b> · ${recState.roster.services.length} mục
                </span>
            `;
        }

        // Update active tab button
        ['overview', 'matrix', 'mapping'].forEach(t => {
            const btn = document.getElementById(`recTabBtn_${t}`);
            if (btn) btn.classList.toggle('active', recState.activeTab === t);
        });

        // Update confirm clear button
        const clearBtn = document.getElementById('recClearBtn');
        if (clearBtn) {
            if (recState.confirmClear) {
                clearBtn.textContent = 'Bấm lần nữa để xóa';
                clearBtn.style.background = 'var(--danger)';
                clearBtn.style.color = '#fff';
                clearBtn.style.borderColor = 'var(--danger)';
            } else {
                clearBtn.textContent = 'Xóa danh mục';
                clearBtn.style.background = '';
                clearBtn.style.color = '';
                clearBtn.style.borderColor = '';
            }
        }

        if (recState.activeTab === 'overview') {
            body.innerHTML = renderOverviewTab(result);
        } else if (recState.activeTab === 'matrix') {
            body.innerHTML = renderMatrixTab(result);
        } else {
            body.innerHTML = renderMappingTab(result);
        }
    }

    function renderOverviewTab(result) {
        const s = result.summary;
        const missingRows = result.rows.filter(r => r.rowStatus === 'missing');
        const noPdfRows = result.rows.filter(r => r.rowStatus === 'no_pdf');
        const doneRows = result.rows.filter(r => r.rowStatus === 'done');
        const extraOnlyRows = result.rows.filter(r => r.extraList.length > 0);

        let html = `
            <div class="rec-kpi-grid">
                <div class="rec-kpi-card">
                    <div class="rec-kpi-label">Tổng đoàn khám</div>
                    <div class="rec-kpi-val">${s.total}</div>
                </div>
                <div class="rec-kpi-card rec-kpi-success">
                    <div class="rec-kpi-label">Đủ kết quả</div>
                    <div class="rec-kpi-val">${s.done}</div>
                </div>
                <div class="rec-kpi-card rec-kpi-danger">
                    <div class="rec-kpi-label">Đang thiếu KQ</div>
                    <div class="rec-kpi-val">${s.missing}</div>
                </div>
                <div class="rec-kpi-card rec-kpi-warn">
                    <div class="rec-kpi-label">Chưa có PDF</div>
                    <div class="rec-kpi-val">${s.noPdf}</div>
                </div>
                <div class="rec-kpi-card rec-kpi-purple">
                    <div class="rec-kpi-label">Lệch tên / Ngoài DS</div>
                    <div class="rec-kpi-val">${s.unmatchedPdf}</div>
                </div>
            </div>
        `;

        // 1. Bệnh nhân có PDF nhưng đang thiếu kết quả
        html += `<div class="rec-section">
            <div class="rec-section-head">
                <span class="rec-dot rec-dot-danger"></span>
                <b>Bệnh nhân đã có PDF nhưng còn thiếu kết quả (${missingRows.length})</b>
            </div>`;
        if (missingRows.length === 0) {
            html += `<div class="rec-empty-note">Không có bệnh nhân nào bị thiếu kết quả trong số các PDF đã nạp.</div>`;
        } else {
            html += `<div class="rec-patient-cards">`;
            missingRows.forEach(r => {
                const pct = r.requiredCount > 0 ? Math.round((r.completedCount / r.requiredCount) * 100) : 100;
                const chips = [
                    ...r.partialList.map(item => `<span class="rec-chip rec-chip-partial" title="Thiếu: ${esc(item.missingParts.join(', '))}">${esc(item.svc.shortName)} (thiếu ${esc(item.missingParts.join(', '))})</span>`),
                    ...r.missingList.map(svc => `<span class="rec-chip rec-chip-danger" title="${esc(svc.rawName)}">${esc(svc.shortName)}</span>`),
                    ...r.externalList.map(svc => `<span class="rec-chip rec-chip-ext" title="Chờ KQ gửi ngoài: ${esc(svc.rawName)}">⏳ ${esc(svc.shortName)}</span>`),
                    ...r.extraList.map(item => `<span class="rec-chip rec-chip-purple" title="Làm dư ngoài danh mục: ${esc(item.val)}">+ ${esc(item.svc.shortName)}</span>`)
                ].join('');

                html += `
                    <div class="rec-patient-card">
                        <div class="rec-patient-top">
                            <div>
                                <span class="rec-stt">#${esc(r.rosterPatient.stt)}</span>
                                <b>${esc(r.rosterPatient.name)}</b>
                            </div>
                            <span class="rec-progress-badge">${r.completedCount}/${r.requiredCount} mục (${pct}%)</span>
                        </div>
                        <div class="rec-chip-list">${chips}</div>
                    </div>
                `;
            });
            html += `</div>`;
        }
        html += `</div>`;

        // 2. Bệnh nhân chưa có PDF
        html += `<div class="rec-section">
            <div class="rec-section-head">
                <span class="rec-dot rec-dot-warn"></span>
                <b>Chưa có file PDF (${noPdfRows.length} người)</b>
            </div>`;
        if (noPdfRows.length === 0) {
            html += `<div class="rec-empty-note">Đã nạp đủ file PDF cho toàn bộ danh sách!</div>`;
        } else {
            html += `<div class="rec-chip-list">`;
            noPdfRows.forEach(r => {
                html += `<span class="rec-chip rec-chip-warn">#${esc(r.rosterPatient.stt)} ${esc(r.rosterPatient.name)} <small>(${r.requiredCount} mục)</small></span>`;
            });
            html += `</div>`;
        }
        html += `</div>`;

        // 3. Bệnh nhân trong PDF không khớp tên với danh mục
        if (result.unmatchedPdfPatients.length > 0) {
            html += `<div class="rec-section">
                <div class="rec-section-head">
                    <span class="rec-dot rec-dot-purple"></span>
                    <b>PDF không có trong danh mục / Lệch chính tả tên (${result.unmatchedPdfPatients.length})</b>
                </div>
                <div class="rec-chip-list">
                    ${result.unmatchedPdfPatients.map(p => `<span class="rec-chip rec-chip-purple">${esc(p.hoTen || '(Không nhận được tên)')}</span>`).join('')}
                </div>
            </div>`;
        }

        // 4. Các ca có làm dư ngoài danh mục
        if (extraOnlyRows.length > 0) {
            html += `<div class="rec-section">
                <div class="rec-section-head">
                    <span class="rec-dot rec-dot-purple"></span>
                    <b>Phát sinh kết quả ngoài danh mục (${extraOnlyRows.length} người)</b>
                </div>
                <div class="rec-patient-cards">
                    ${extraOnlyRows.map(r => `
                        <div class="rec-patient-card">
                            <div class="rec-patient-top">
                                <div><span class="rec-stt">#${esc(r.rosterPatient.stt)}</span> <b>${esc(r.rosterPatient.name)}</b></div>
                            </div>
                            <div class="rec-chip-list">
                                ${r.extraList.map(e => `<span class="rec-chip rec-chip-purple" title="${esc(e.val)}">+ ${esc(e.svc.shortName)}</span>`).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>`;
        }

        // 5. Bệnh nhân đã đủ 100%
        html += `<div class="rec-section">
            <div class="rec-section-head" style="cursor: pointer;" onclick="window.toggleReconcileDoneList()">
                <span class="rec-dot rec-dot-success"></span>
                <b>Đã đủ 100% kết quả (${doneRows.length} người)</b>
                <span style="margin-left:auto; font-size:12px; color:var(--primary);">${recState.showDoneList ? 'Ẩn bớt ▲' : 'Xem danh sách ▼'}</span>
            </div>`;
        if (recState.showDoneList) {
            if (doneRows.length === 0) {
                html += `<div class="rec-empty-note">Chưa có bệnh nhân nào đủ 100%.</div>`;
            } else {
                html += `<div class="rec-chip-list">` + doneRows.map(r => {
                    const extNote = r.externalList.length ? ` (chờ ${r.externalList.map(e => e.shortName).join(', ')})` : '';
                    return `<span class="rec-chip rec-chip-success">#${esc(r.rosterPatient.stt)} ${esc(r.rosterPatient.name)}${esc(extNote)}</span>`;
                }).join('') + `</div>`;
            }
        }
        html += `</div>`;

        return html;
    }

    function renderMatrixTab(result) {
        let services = result.roster.services.filter(svc => svc.mode !== 'skip');
        let rows = result.rows;

        if (recState.matrixFilter === 'missing_rows') {
            rows = rows.filter(r => r.rowStatus === 'missing' || r.rowStatus === 'no_pdf');
        } else if (recState.matrixFilter === 'missing_cols') {
            services = services.filter(svc => (result.serviceStats[svc.id]?.missing || 0) > 0);
            rows = rows.filter(r => r.rowStatus === 'missing');
        } else if (recState.matrixFilter === 'extra') {
            rows = rows.filter(r => r.extraList.length > 0);
            services = services.filter(svc => (result.serviceStats[svc.id]?.extra || 0) > 0);
        }

        const filterBtns = [
            { id: 'all', label: 'Tất cả' },
            { id: 'missing_rows', label: 'Chỉ BN thiếu / chưa có PDF' },
            { id: 'missing_cols', label: 'Chỉ mục đang thiếu KQ' },
            { id: 'extra', label: 'Chỉ phát sinh ngoài DM' }
        ].map(f => `<button class="filter-pill ${recState.matrixFilter === f.id ? 'active' : ''}" onclick="window.setReconcileMatrixFilter('${f.id}')">${f.label}</button>`).join('');

        const legend = `
            <div class="rec-legend">
                <span><b class="rec-cell-ok">✓</b> Đủ</span>
                <span><b class="rec-cell-missing">✕</b> Thiếu</span>
                <span><b class="rec-cell-partial">~</b> Thiếu 1 phần</span>
                <span><b class="rec-cell-ext">⏳</b> Chờ gửi ngoài</span>
                <span><b class="rec-cell-nopdf">?</b> Chưa có PDF</span>
                <span><b class="rec-cell-extra">+</b> Ngoài DM</span>
            </div>
        `;

        if (rows.length === 0 || services.length === 0) {
            return `<div class="rec-matrix-bar"><div style="display:flex;gap:6px;flex-wrap:wrap;">${filterBtns}</div>${legend}</div>
                    <div class="rec-empty-note" style="padding:36px; text-align:center;">Không có dữ liệu khớp bộ lọc hiện tại.</div>`;
        }

        const thead = `
            <thead>
                <tr>
                    <th class="rec-m-sticky rec-m-stt">STT</th>
                    <th class="rec-m-sticky rec-m-name">Họ và tên</th>
                    <th class="rec-m-sticky rec-m-prog">Tiến độ</th>
                    ${services.map(svc => {
                        const missCount = result.serviceStats[svc.id]?.missing || 0;
                        const badge = missCount > 0 ? `<span class="rec-col-miss">${missCount}</span>` : '';
                        return `<th title="${esc(svc.rawName)}">${esc(svc.shortName)}${badge}</th>`;
                    }).join('')}
                </tr>
            </thead>
        `;

        const tbody = `
            <tbody>
                ${rows.map(r => {
                    const progText = r.rowStatus === 'no_pdf'
                        ? `<span style="color:#d97706;">Chưa PDF</span>`
                        : `<span style="color:${r.rowStatus === 'done' ? 'var(--success)' : 'var(--danger)'}; font-weight:600;">${r.completedCount}/${r.requiredCount}</span>`;

                    const tds = services.map(svc => {
                        const c = r.cells[svc.id];
                        if (c.state === 'ok') return `<td class="rec-m-cell rec-cell-ok" title="${esc(svc.rawName + ': ' + c.detail)}">✓</td>`;
                        if (c.state === 'missing') return `<td class="rec-m-cell rec-cell-missing" title="${esc(svc.rawName + ' — Thiếu KQ')}">✕</td>`;
                        if (c.state === 'partial') return `<td class="rec-m-cell rec-cell-partial" title="${esc(c.detail)}">~</td>`;
                        if (c.state === 'external') return `<td class="rec-m-cell rec-cell-ext" title="${esc(svc.rawName + ' — Chờ gửi ngoài')}">⏳</td>`;
                        if (c.state === 'no_pdf') return `<td class="rec-m-cell rec-cell-nopdf" title="Chưa có PDF">?</td>`;
                        if (c.state === 'extra') return `<td class="rec-m-cell rec-cell-extra" title="${esc(c.detail)}">+</td>`;
                        return `<td class="rec-m-cell rec-cell-none">—</td>`;
                    }).join('');

                    return `
                        <tr>
                            <td class="rec-m-sticky rec-m-stt">${esc(r.rosterPatient.stt)}</td>
                            <td class="rec-m-sticky rec-m-name" title="${esc(r.rosterPatient.name)}">${esc(r.rosterPatient.name)}</td>
                            <td class="rec-m-sticky rec-m-prog">${progText}</td>
                            ${tds}
                        </tr>
                    `;
                }).join('')}
            </tbody>
        `;

        return `
            <div class="rec-matrix-bar">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">${filterBtns}</div>
                ${legend}
            </div>
            <div class="rec-matrix-wrap">
                <table class="rec-matrix-table">${thead}${tbody}</table>
            </div>
        `;
    }

    function renderMappingTab(result) {
        // Kiểm tra thử với các bệnh nhân đã nạp PDF xem mỗi dịch vụ Excel đang khớp cột PDF nào
        const samplePatients = state.currentData || [];
        return `
            <div style="font-size: 12.5px; color: var(--text-secondary); margin-bottom: 12px;">
                Tùy chỉnh cách tính cho từng dịch vụ trong file <b>${esc(result.roster.fileName)}</b>. Các mục không có phiếu kết quả trong PDF (như <i>Khám tổng quát</i>) nên đặt là <b>Bỏ qua</b>; xét nghiệm gửi ngoài (như <i>Thinprep</i>) đặt là <b>Gửi ngoài</b> để theo dõi riêng.
            </div>
            <div class="rec-matrix-wrap">
                <table class="preview-table">
                    <thead>
                        <tr>
                            <th style="width:44px; text-align:center;">#</th>
                            <th>Tên dịch vụ trong Excel</th>
                            <th style="width:165px;">Chế độ đối chiếu</th>
                            <th>Cột PDF đang khớp (mẫu)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${result.roster.services.map((svc, idx) => {
                            let matchedSample = new Set();
                            samplePatients.forEach(p => {
                                const res = evaluateServiceForPatient(svc, p);
                                (res.matchedKeys || []).forEach(k => matchedSample.add(k));
                            });
                            const matchedArr = Array.from(matchedSample);
                            const matchedHtml = matchedArr.length > 0
                                ? matchedArr.slice(0, 4).map(k => `<span class="rec-chip rec-chip-success">${esc(k)}</span>`).join(' ') + (matchedArr.length > 4 ? ` <span style="font-size:11px;color:var(--text-muted);">+${matchedArr.length - 4}</span>` : '')
                                : `<span style="font-size:12px; color:var(--text-muted);">Chưa thấy trong PDF hiện tại</span>`;

                            return `
                                <tr>
                                    <td style="text-align:center; color:var(--text-muted);">${idx + 1}</td>
                                    <td>
                                        <div style="font-weight:500;">${esc(svc.rawName)}</div>
                                        <div style="font-size:11px; color:var(--text-muted);">Nhãn gọn: ${esc(svc.shortName)} · ${result.serviceStats[svc.id]?.ordered || 0} BN đăng ký</div>
                                    </td>
                                    <td>
                                        <select class="rec-mode-select" onchange="window.toggleReconcileServiceMode('${svc.id}', this.value)">
                                            <option value="normal" ${svc.mode === 'normal' ? 'selected' : ''}>Bắt buộc đủ KQ</option>
                                            <option value="external" ${svc.mode === 'external' ? 'selected' : ''}>Gửi ngoài (chờ KQ)</option>
                                            <option value="skip" ${svc.mode === 'skip' ? 'selected' : ''}>Bỏ qua (không PDF)</option>
                                        </select>
                                    </td>
                                    <td>${matchedHtml}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // ================= 5. COPY ZALO & XUẤT EXCEL ĐỐI CHIẾU =================

    function copyZaloReport() {
        const result = computeReconciliation();
        if (!result) return showToast('Chưa nạp file danh mục khám!', true);

        const today = new Date().toLocaleDateString('vi-VN');
        const s = result.summary;
        const lines = [
            `📋 BÁO CÁO ĐỐI CHIẾU KQ KHÁM (${today})`,
            `Tổng đoàn: ${s.total} BN | Đủ: ${s.done} | Thiếu KQ: ${s.missing} | Chưa có PDF: ${s.noPdf}`
        ];

        const missingRows = result.rows.filter(r => r.rowStatus === 'missing');
        if (missingRows.length > 0) {
            lines.push('');
            lines.push(`⚠️ ĐÃ CÓ PDF NHƯNG THIẾU KQ (${missingRows.length} BN):`);
            missingRows.forEach(r => {
                const parts = [
                    ...r.partialList.map(i => `${i.svc.shortName} (thiếu ${i.missingParts.join('/')})`),
                    ...r.missingList.map(svc => svc.shortName)
                ];
                lines.push(`- ${r.rosterPatient.name} (${r.completedCount}/${r.requiredCount}): thiếu ${parts.join(', ')}`);
            });
        }

        const extWaiting = result.rows.filter(r => r.externalList.length > 0);
        if (extWaiting.length > 0) {
            lines.push('');
            lines.push(`⏳ CHỜ KQ GỬI NGOÀI (${extWaiting.length} BN):`);
            extWaiting.forEach(r => {
                lines.push(`- ${r.rosterPatient.name}: ${r.externalList.map(e => e.shortName).join(', ')}`);
            });
        }

        const noPdfRows = result.rows.filter(r => r.rowStatus === 'no_pdf');
        if (noPdfRows.length > 0) {
            lines.push('');
            lines.push(`📄 CHƯA CÓ PDF (${noPdfRows.length} BN):`);
            lines.push(noPdfRows.map(r => `${r.rosterPatient.stt}. ${r.rosterPatient.name}`).join(', '));
        }

        if (result.unmatchedPdfPatients.length > 0) {
            lines.push('');
            lines.push(`❓ PDF LỆCH TÊN / NGOÀI DANH SÁCH (${result.unmatchedPdfPatients.length}):`);
            lines.push(result.unmatchedPdfPatients.map(p => p.hoTen || '(Trống)').join(', '));
        }

        const text = lines.join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => showToast('Đã copy báo cáo để dán vào Zalo!'))
                .catch(() => fallbackCopyText(text));
        } else {
            fallbackCopyText(text);
        }
    }

    function fallbackCopyText(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showToast('Đã copy báo cáo để dán vào Zalo!');
        } catch (e) {
            showToast('Không copy được, vui lòng thử lại!', true);
        }
        document.body.removeChild(ta);
    }

    function exportReconcileExcel() {
        const result = computeReconciliation();
        if (!result) return showToast('Chưa nạp file danh mục khám!', true);

        const wb = XLSX.utils.book_new();
        const today = new Date().toLocaleDateString('vi-VN');
        const activeServices = result.roster.services.filter(svc => svc.mode !== 'skip');

        // ---- SHEET 1: TỔNG HỢP THIẾU ----
        const summaryData = [
            ['BÁO CÁO ĐỐI CHIẾU DANH MỤC KHÁM'],
            [`File danh mục: ${result.roster.fileName} | Ngày đối chiếu: ${today}`],
            [],
            ['STT', 'Họ và tên', 'Trạng thái', 'Tiến độ', 'Các mục đang thiếu KQ', 'Chờ gửi ngoài', 'Phát sinh ngoài danh mục']
        ];

        result.rows.forEach(r => {
            const stLabel = r.rowStatus === 'no_pdf' ? 'Chưa có PDF' : (r.rowStatus === 'done' ? 'Đủ KQ' : 'Thiếu KQ');
            const prog = r.rowStatus === 'no_pdf' ? `0/${r.requiredCount}` : `${r.completedCount}/${r.requiredCount}`;
            const missStr = [
                ...r.partialList.map(i => `${i.svc.shortName} (thiếu ${i.missingParts.join(', ')})`),
                ...r.missingList.map(svc => svc.shortName)
            ].join('; ');
            const extStr = r.externalList.map(e => e.shortName).join('; ');
            const extraStr = r.extraList.map(e => e.svc.shortName).join('; ');
            summaryData.push([r.rosterPatient.stt, r.rosterPatient.name, stLabel, prog, missStr, extStr, extraStr]);
        });

        const ws1 = XLSX.utils.aoa_to_sheet(summaryData);
        ws1['!merges'] = [
            { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
            { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } }
        ];
        ws1['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 15 }, { wch: 10 }, { wch: 45 }, { wch: 20 }, { wch: 25 }];
        styleWorksheet(ws1, 3, (R, C, cell) => {
            if (R > 3 && C === 2) {
                if (cell.v === 'Đủ KQ') cell.s.fill = { fgColor: { rgb: 'DCFCE7' } };
                else if (cell.v === 'Thiếu KQ') cell.s.fill = { fgColor: { rgb: 'FEE2E2' } };
                else if (cell.v === 'Chưa có PDF') cell.s.fill = { fgColor: { rgb: 'FEF3C7' } };
            }
            if (R > 3 && (C === 1 || C >= 4)) cell.s.alignment.horizontal = 'left';
        });
        ws1['!freeze'] = { xSplit: '0', ySplit: '4' };
        XLSX.utils.book_append_sheet(wb, ws1, 'TongHopThieu');

        // ---- SHEET 2: MA TRẬN ĐỐI CHIẾU ----
        const matrixData = [
            ['STT', 'Họ và tên', 'Tiến độ', ...activeServices.map(s => s.shortName)]
        ];
        result.rows.forEach(r => {
            const prog = r.rowStatus === 'no_pdf' ? 'Chưa PDF' : `${r.completedCount}/${r.requiredCount}`;
            const vals = activeServices.map(svc => {
                const st = r.cells[svc.id].state;
                if (st === 'ok') return 'Đủ';
                if (st === 'missing') return 'Thiếu';
                if (st === 'partial') return 'Thiếu 1 phần';
                if (st === 'external') return 'Chờ ngoài';
                if (st === 'no_pdf') return 'Chưa PDF';
                if (st === 'extra') return 'Ngoài DM';
                return '';
            });
            matrixData.push([r.rosterPatient.stt, r.rosterPatient.name, prog, ...vals]);
        });

        const ws2 = XLSX.utils.aoa_to_sheet(matrixData);
        ws2['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 11 }, ...activeServices.map(() => ({ wch: 13 }))];
        styleWorksheet(ws2, 0, (R, C, cell) => {
            if (R > 0 && C === 1) cell.s.alignment.horizontal = 'left';
            if (R > 0 && C >= 3) {
                if (cell.v === 'Đủ') { cell.s.fill = { fgColor: { rgb: 'DCFCE7' } }; cell.s.font.color = { rgb: '15803D' }; }
                else if (cell.v === 'Thiếu') { cell.s.fill = { fgColor: { rgb: 'FEE2E2' } }; cell.s.font.color = { rgb: 'B91C1C' }; cell.s.font.bold = true; }
                else if (cell.v === 'Thiếu 1 phần') { cell.s.fill = { fgColor: { rgb: 'FFEDD5' } }; cell.s.font.color = { rgb: 'C2410C' }; }
                else if (cell.v === 'Chưa PDF') { cell.s.fill = { fgColor: { rgb: 'FEF3C7' } }; cell.s.font.color = { rgb: 'B45309' }; }
                else if (cell.v === 'Chờ ngoài') { cell.s.fill = { fgColor: { rgb: 'E0F2FE' } }; cell.s.font.color = { rgb: '0369A1' }; }
                else if (cell.v === 'Ngoài DM') { cell.s.fill = { fgColor: { rgb: 'F3E8FF' } }; cell.s.font.color = { rgb: '7E22CE' }; }
            }
        });
        ws2['!freeze'] = { xSplit: '3', ySplit: '1' };
        XLSX.utils.book_append_sheet(wb, ws2, 'MaTranDoiChieu');

        XLSX.writeFile(wb, `DoiChieu_${new Date().toISOString().slice(0, 10)}.xlsx`);
        showToast('Đã xuất file Excel đối chiếu!');
    }

    function styleWorksheet(ws, headerRowIdx, customizer) {
        const range = XLSX.utils.decode_range(ws['!ref']);
        const borderAll = {
            top: { style: 'thin', color: { rgb: 'CBD5E1' } },
            bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
            left: { style: 'thin', color: { rgb: 'CBD5E1' } },
            right: { style: 'thin', color: { rgb: 'CBD5E1' } }
        };
        for (let R = range.s.r; R <= range.e.r; ++R) {
            for (let C = range.s.c; C <= range.e.c; ++C) {
                const addr = XLSX.utils.encode_cell({ r: R, c: C });
                if (!ws[addr]) ws[addr] = { t: 's', v: '' };
                const cell = ws[addr];
                cell.s = {
                    font: { name: 'Times New Roman', sz: 11 },
                    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
                    border: R < headerRowIdx ? {} : borderAll
                };
                if (R === 0 && headerRowIdx > 0) {
                    cell.s.font = { name: 'Times New Roman', sz: 14, bold: true, color: { rgb: '1D4ED8' } };
                } else if (R === 1 && headerRowIdx > 1) {
                    cell.s.font = { name: 'Times New Roman', sz: 11, italic: true };
                } else if (R === headerRowIdx) {
                    cell.s.font = { name: 'Times New Roman', sz: 11, bold: true };
                    cell.s.fill = { fgColor: { rgb: 'F1F5F9' } };
                }
                if (customizer) customizer(R, C, cell);
            }
        }
    }

    // ================= 6. PUBLIC HANDLERS =================

    window.openReconcileModal = function () {
        if (!recState.roster) loadRosterFromStorage();
        recState.confirmClear = false;
        const modal = document.getElementById('reconcileModal');
        if (modal) modal.classList.add('active');
        renderModal();
    };

    window.closeReconcileModal = function (e) {
        if (e && e.target !== e.currentTarget) return;
        const modal = document.getElementById('reconcileModal');
        if (modal) modal.classList.remove('active');
    };

    window.handleReconcileFile = async function (input) {
        const file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        try {
            const buf = await file.arrayBuffer();
            recState.roster = parseRosterWorkbook(buf, file.name);
            recState.activeTab = 'overview';
            recState.confirmClear = false;
            saveRosterToStorage();
            renderModal();
            showToast(`Đã nạp danh mục: ${recState.roster.patients.length} BN, ${recState.roster.services.length} dịch vụ!`);
        } catch (err) {
            console.error('[Reconcile] Lỗi đọc Excel:', err);
            showToast(err.message || 'Không đọc được file danh mục Excel!', true);
        }
    };

    window.clearReconcileRoster = function () {
        if (!recState.confirmClear) {
            recState.confirmClear = true;
            renderModal();
            setTimeout(() => {
                if (recState.confirmClear) {
                    recState.confirmClear = false;
                    renderModal();
                }
            }, 3500);
            return;
        }
        recState.roster = null;
        recState.confirmClear = false;
        saveRosterToStorage();
        renderModal();
        showToast('Đã xóa danh mục đối chiếu!');
    };

    window.setReconcileTab = function (tab) {
        recState.activeTab = tab;
        renderModal();
    };

    window.setReconcileMatrixFilter = function (filter) {
        recState.matrixFilter = filter;
        renderModal();
    };

    window.toggleReconcileServiceMode = function (svcId, mode) {
        if (!recState.roster) return;
        const svc = recState.roster.services.find(s => s.id === svcId);
        if (svc) {
            svc.mode = mode;
            saveRosterToStorage();
            renderModal();
        }
    };

    window.toggleReconcileDoneList = function () {
        recState.showDoneList = !recState.showDoneList;
        renderModal();
    };

    window.copyReconcileZaloReport = copyZaloReport;
    window.exportReconcileExcel = exportReconcileExcel;

    document.addEventListener('DOMContentLoaded', loadRosterFromStorage);
})();