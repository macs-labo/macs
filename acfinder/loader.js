/* システム初期化処理 header.js から移動 */

// FOUC (Flash of Unstyled Content) を防ぐため、CSS読み込み前にテーマを適用
(function() {
	const theme = localStorage.getItem('theme') || 'light';
	document.documentElement.setAttribute('data-theme', theme);
})();

// Service Worker の登録
if ('serviceWorker' in navigator) {
	window.addEventListener('load', () => {
		navigator.serviceWorker.register('./sw.js')
			.then(reg => console.log('[PWA] ServiceWorker registered'))
			.catch(err => console.error('[PWA] ServiceWorker registration failed', err));
	});
}

/* 共通ヘッダー表示＆データベースローダー */

// 利用上の注意点修正日
const cautionDate = Date.parse('2026/3/1');

// データベース設定
const debug = !window.location.href.includes('/acfinder/') || window.location.href.includes('-git-');
var db = null;
var tables = []; // テーブルインスタンスを保持する配列
var lastUpdate = '';
var currentDbUpdate = '';
var dbStatusCached = false;

const github = 'https://raw.githubusercontent.com/macs-labo/macs';
const previewBranchMatch = window.location.hostname.match(/^macs-git-(.+?)-[^.]+\.vercel\.app$/);
const dbBranch = previewBranchMatch ? previewBranchMatch[1] : 'main';
const datdir = `${github}/${dbBranch}/data/`;
const maindb = 'acis';
const subdb  = 'spec';
const local  = window.location.protocol.indexOf('file:') === 0;
const isElectron = typeof window.electronAPI !== 'undefined';
const isFileSystemAccessSupported = 'showOpenFilePicker' in window; // File System Access API サポート判定

// 公開用の自動ログキャンセル
if (!debug) {
	const noop = function() {};
	console.log = noop;
	console.info = noop;
	console.warn = noop; // 警告も消したい場合
}

// WASM メモリの捕捉（捕捉完了後に自動でフックを解除）
let capturedWasmMemory = null;
(function() {
	if (typeof WebAssembly === 'undefined') return;
	const origInstantiate = WebAssembly.instantiate;
	const origStreaming = WebAssembly.instantiateStreaming;

	function restoreHooks() {
		WebAssembly.instantiate = origInstantiate;
		if (origStreaming) {
			WebAssembly.instantiateStreaming = origStreaming;
		}
	}

	function extractMemory(res) {
		const inst = res && (res.instance || res);
		if (inst && inst.exports) {
			for (const exp of Object.values(inst.exports)) {
				if (exp instanceof WebAssembly.Memory) {
					capturedWasmMemory = exp;
					restoreHooks(); // 捕捉できたら即座にフックを解除
					break;
				}
			}
		}
		return res;
	}

	WebAssembly.instantiate = async function(...args) {
		return extractMemory(await origInstantiate.apply(this, args));
	};

	if (origStreaming) {
		WebAssembly.instantiateStreaming = async function(...args) {
			return extractMemory(await origStreaming.apply(this, args));
		};
	}
})();

/**
 * フィルター履歴管理ヘルパークラス（PCキーボード上下選択・タッチ選択/削除対応）
 */
if (typeof FilterHistoryHelper === 'undefined') {
	window.FilterHistoryHelper = class FilterHistoryHelper {
		constructor(inputEl, buttonEl, onExecuteCallback, options = {}) {
			this.input = inputEl;
			this.button = buttonEl;
			this.onExecute = onExecuteCallback;
			this.storageKey = options.storageKey || 'filterHistory';
			this.maxItems = options.maxItems || 30;
			this.downward = options.downward !== false;
			this.selectedIndex = -1;
			this.listEl = null;

			if (!this.input || !this.button) return;
			this._initDom();
			this._setupEvents();
		}

		_initDom() {
			this.input.setAttribute('autocomplete', 'off');
			const form = this.input.closest('form') || this.input.parentElement;
			if (form) {
				if (getComputedStyle(form).position === 'static') {
					form.style.position = 'relative';
				}
				const existing = form.querySelector('.filter-history');
				if (existing) existing.remove();

				this.listEl = document.createElement('ul');
				this.listEl.className = 'filter-history hidden';
				if (this.downward) {
					this.listEl.style.top = '100%';
					this.listEl.style.bottom = 'auto';
					this.listEl.style.margin = '2px 0 0 0';
					this.listEl.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.25)';
				}
				form.appendChild(this.listEl);
			}
		}

		getHistory() {
			try {
				const raw = localStorage.getItem(this.storageKey);
				const list = raw ? JSON.parse(raw) : [];
				return Array.isArray(list) ? list : [];
			} catch (e) {
				return [];
			}
		}

		save(term) {
			const trimmed = term.trim();
			if (!trimmed) return;
			let list = this.getHistory().filter(item => item !== trimmed);
			list.unshift(trimmed);
			if (list.length > this.maxItems) {
				list = list.slice(0, this.maxItems);
			}
			try {
				localStorage.setItem(this.storageKey, JSON.stringify(list));
			} catch (e) {
			}
		}

		remove(term) {
			const list = this.getHistory().filter(item => item !== term);
			try {
				localStorage.setItem(this.storageKey, JSON.stringify(list));
			} catch (e) {
			}
		}

		render(filterKeyword = '') {
			if (!this.listEl) return;
			const allHistory = this.getHistory();
			const kw = filterKeyword.trim().toLowerCase();
			const filtered = kw
				? allHistory.filter(item => item.toLowerCase().includes(kw))
				: allHistory;

			this.selectedIndex = -1;
			if (filtered.length === 0) {
				this.listEl.innerHTML = '';
				this.listEl.classList.add('hidden');
				return;
			}

			this.listEl.innerHTML = filtered.map((item, idx) => {
				const escaped = item
					.replace(/&/g, '&amp;')
					.replace(/</g, '&lt;')
					.replace(/>/g, '&gt;')
					.replace(/"/g, '&quot;');
				return `<li data-index="${idx}" data-value="${escaped}">
					<span class="history-text">${escaped}</span>
					<span class="history-del" title="履歴から削除">×</span>
				</li>`;
			}).join('');
			this.listEl.classList.remove('hidden');
		}

		hide() {
			if (!this.listEl) return;
			this.listEl.classList.add('hidden');
			this.selectedIndex = -1;
		}

		_updateSelection(items) {
			items.forEach((li, idx) => {
				const active = idx === this.selectedIndex;
				li.classList.toggle('active', active);
				if (active) {
					li.scrollIntoView({ block: 'nearest' });
					this.input.value = li.dataset.value;
					if (this.button && this.button.textContent === '解除') {
						this.button.textContent = '絞込';
					}
				}
			});
		}

		_setupEvents() {
			const defaultBtnText = '絞込';

			this.button.addEventListener('click', () => {
				this.hide();
				this.onExecute(true);
			});
			this.button.addEventListener('mousedown', (e) => {
				if (document.activeElement === this.input) e.preventDefault();
			});

			this.input.addEventListener('change', (e) => this.onExecute(e.isTrusted));

			// フォーカス・クリック時は入力文字があっても全履歴を表示
			this.input.addEventListener('focus', () => {
				this.render('');
			});
			this.input.addEventListener('click', () => {
				if (this.listEl && this.listEl.classList.contains('hidden')) {
					this.render('');
				}
			});

			// 文字入力時はインクリメンタルサーチ、空になったら絞り込みを自動解除
			this.input.addEventListener('input', (e) => {
				const val = e.target.value;
				if (this.button.textContent === '解除') {
					this.button.textContent = defaultBtnText;
				}
				if (val === '') {
					this.onExecute(false);
					this.render('');
				} else {
					this.render(val);
				}
			});

			this.input.addEventListener('keydown', (e) => {
				if (!this.listEl) return;
				const isHidden = this.listEl.classList.contains('hidden');
				const items = Array.from(this.listEl.querySelectorAll('li'));

				if (e.key === 'ArrowDown') {
					e.preventDefault();
					if (isHidden) {
						this.render(this.input.value);
						return;
					}
					if (items.length > 0) {
						this.selectedIndex = (this.selectedIndex + 1) % items.length;
						this._updateSelection(items);
					}
				} else if (e.key === 'ArrowUp') {
					e.preventDefault();
					if (isHidden) {
						this.render(this.input.value);
						return;
					}
					if (items.length > 0) {
						this.selectedIndex = (this.selectedIndex - 1 + items.length) % items.length;
						this._updateSelection(items);
					}
				} else if (e.key === 'Escape') {
					if (!isHidden) {
						e.preventDefault();
						this.hide();
					}
				} else if (e.key === 'Enter') {
					e.preventDefault();
					if (!isHidden && this.selectedIndex >= 0 && items[this.selectedIndex]) {
						this.input.value = items[this.selectedIndex].dataset.value;
						if (this.button.textContent === '解除') {
							this.button.textContent = defaultBtnText;
						}
					}
					this.hide();
					this.onExecute(true);
				}
			});

			if (this.listEl) {
				this.listEl.addEventListener('mousedown', (e) => {
					e.preventDefault();
					const delBtn = e.target.closest('.history-del');
					const li = e.target.closest('li');
					if (!li) return;

					const val = li.dataset.value;
					if (delBtn) {
						this.remove(val);
						this.render(this.input.value);
					} else {
						this.input.value = val;
						if (this.button.textContent === '解除') {
							this.button.textContent = defaultBtnText;
						}
						this.hide();
						this.onExecute(true);
					}
				});
			}

			this.input.addEventListener('blur', () => {
				this.hide();
			});
		}
	};
}

/**
 * 検索語が「数字のみ / 数値範囲」または「数値 + 単位」の場合にマッチャーを返す（該当しない場合は null）
 * @param {string} term 半角化済みの検索語
 * @param {boolean} matchNumForward
 *   - false（デフォルト）: 単位なしの数字検索は完全一致、範囲検索（1000-2000, -1000, 1000-）は文中の数値や範囲表記にもマッチ
 *   - true（ChemListManager用）: 単位なしの数字・範囲検索では、先頭/区切り直後の独立した単一数値のみを対象にする
 */
function createUnitRangeMatcher(term, matchNumForward = false) {
	const rangeSep = '[~～〜\\-ー－−‐‑‒–—―]';
	const numPat = '\\d[\\d,]*(?:\\.\\d+)?';

	// ------------------------------------------------------------
	// パターンA: 数字のみ（例: "1000"）または 数値範囲指定（例: "1000-2000", "-1000", "1000-"）
	// ------------------------------------------------------------
	const pureNumOrRangeRegex = new RegExp(
		`^(?:(${numPat})|(${numPat})\\s*${rangeSep}\\s*(${numPat})|${rangeSep}\\s*(${numPat})|(${numPat})\\s*${rangeSep})$`
	);
	const pureMatch = term.match(pureNumOrRangeRegex);

	if (pureMatch) {
		let mode; // 'exact' | 'both' | 'maxOnly' | 'minOnly'
		let searchMin, searchMax;

		if (pureMatch[1] !== undefined) {
			// 数字のみ（例: "1000"） -> 常に完全一致のみ
			const val = parseFloat(pureMatch[1].replace(/,/g, ''));
			if (Number.isNaN(val)) return null;
			mode = 'exact';
			searchMin = val;
			searchMax = val;
		} else if (pureMatch[2] !== undefined && pureMatch[3] !== undefined) {
			// 両側範囲指定（例: "1000-2000"）
			mode = 'both';
			searchMin = parseFloat(pureMatch[2].replace(/,/g, ''));
			searchMax = parseFloat(pureMatch[3].replace(/,/g, ''));
		} else if (pureMatch[4] !== undefined) {
			// 上限のみ指定（例: "-1000"）
			mode = 'maxOnly';
			searchMin = 0;
			searchMax = parseFloat(pureMatch[4].replace(/,/g, ''));
		} else if (pureMatch[5] !== undefined) {
			// 下限のみ指定（例: "1000-"）
			mode = 'minOnly';
			searchMin = parseFloat(pureMatch[5].replace(/,/g, ''));
			searchMax = Number.POSITIVE_INFINITY;
		}

		if (Number.isNaN(searchMin) || Number.isNaN(searchMax)) return null;
		if (searchMin > searchMax) [searchMin, searchMax] = [searchMax, searchMin];

		const leftBoundary = matchNumForward
			? '(?:^|(?<=[\\t|\\r\\n>]))'
			: '(?<![\\d./])';

		// 範囲表記（例: "1000～2000"）は「検索語も範囲指定（mode !== 'exact'）かつ !matchNumForward」のときだけ範囲として扱う
		// 単一数値検索（mode === 'exact'）のときは単一数値パターンだけを使い、対象側の各数値と完全一致させる
		const targetNumRegex = (mode !== 'exact' && !matchNumForward)
			? new RegExp(
				`${leftBoundary}(${numPat})(?:[^\\d\\s.,~～〜\\-ー－−‐‑‒–—―|<>\\t\\r\\n]*)\\s*${rangeSep}\\s*(${numPat})(?![\\d.])` +
				`|${leftBoundary}(${numPat})(?![\\d.])`,
				'g'
			)
			: new RegExp(`${leftBoundary}(${numPat})(?![\\d.])`, 'g');

		const findMatches = (normTargetText) => {
			const hits = [];
			targetNumRegex.lastIndex = 0;
			let match;
			while ((match = targetNumRegex.exec(normTargetText)) !== null) {
				let isHit = false;
				if (mode !== 'exact' && !matchNumForward && match[1] !== undefined && match[2] !== undefined) {
					// 検索語・対象ともに範囲表記の場合
					const tMin = parseFloat(match[1].replace(/,/g, ''));
					const tMax = parseFloat(match[2].replace(/,/g, ''));
					if (mode === 'maxOnly') {
						isHit = tMax <= searchMax;
					} else if (mode === 'minOnly') {
						isHit = tMin >= searchMin;
					} else {
						isHit = tMin <= searchMax && tMax >= searchMin;
					}
				} else {
					// 単一数値との比較（mode === 'exact' のときは match[1]、範囲検索の単一数値分岐は match[3]）
					const numStr = (mode !== 'exact' && !matchNumForward) ? match[3] : match[1];
					if (numStr !== undefined) {
						const val = parseFloat(numStr.replace(/,/g, ''));
						isHit = val >= searchMin && val <= searchMax;
					}
				}
				if (isHit) {
					hits.push([match.index, match.index + match[0].length]);
				}
			}
			return hits;
		};

		return {
			test(normTargetText) {
				return findMatches(normTargetText).length > 0;
			},
			findMatches
		};
	}

	// ------------------------------------------------------------
	// パターンB: 数値 + 単位（例: "1500倍", "150L/10a", "150ml/株", "7日前"）
	// ------------------------------------------------------------
	const m = term.match(/^(\d[\d,]*(?:\.\d+)?)([^\d\s.,~～〜\-ー－−|][^\s,~～〜\-ー－−|]*)$/);
	if (!m) return null;

	const searchVal = parseFloat(m[1].replace(/,/g, ''));
	if (Number.isNaN(searchVal)) return null;

	const rawUnit = m[2];
	const normUnit = typeof strconv === 'function' ? strconv(rawUnit) : rawUnit.toLowerCase();
	const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

	const perWords = '(?:当たり|当り|あたり)';
	const notPerPrefix = `(?!\\s*${perWords})`;

	if (normUnit === '日前') {
		const daysRegex = new RegExp(
			`(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*日(?:前)?)?\\s*${rangeSep}\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*日(?:前)?(?:\\s*まで)?` +
			`|(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*日前(\\s*まで)?` +
			`|前日(\\s*まで)?`,
			'g'
		);

		const findMatches = (normTargetText) => {
			const hits = [];
			daysRegex.lastIndex = 0;
			let match;
			while ((match = daysRegex.exec(normTargetText)) !== null) {
				let isHit = false;
				if (match[1] !== undefined && match[2] !== undefined) {
					const min = parseFloat(match[1].replace(/,/g, ''));
					const max = parseFloat(match[2].replace(/,/g, ''));
					isHit = match[0].includes('まで')
						? min <= searchVal
						: (searchVal >= min && searchVal <= max);
				} else if (match[3] !== undefined) {
					const val = parseFloat(match[3].replace(/,/g, ''));
					isHit = match[4] !== undefined ? (val <= searchVal) : (val === searchVal);
				} else {
					isHit = match[5] !== undefined ? (1 <= searchVal) : (1 === searchVal);
				}

				if (isHit) {
					hits.push([match.index, match.index + match[0].length]);
				}
			}
			return hits;
		};

		return {
			test(normTargetText) {
				return findMatches(normTargetText).length > 0;
			},
			findMatches
		};
	}

	let rangeRegex;

	if (normUnit.includes('/')) {
		const slashIdx = normUnit.indexOf('/');
		const baseUnit = escapeRe(normUnit.slice(0, slashIdx));
		const rawDenom = normUnit.slice(slashIdx + 1);
		if (!baseUnit || !rawDenom) return null;

		const denomPattern = /^\d/.test(rawDenom)
			? escapeRe(rawDenom)
			: `(?:1\\s*)?${escapeRe(rawDenom)}`;

		const suffixPart =
			`(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*${baseUnit}(?:\\/${denomPattern})?${notPerPrefix})?\\s*${rangeSep}\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${baseUnit}\\/${denomPattern}${notPerPrefix}` +
			`|(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*${baseUnit}\\/${denomPattern}${notPerPrefix}`;

		const prefixPart =
			`${denomPattern}\\s*${perWords}\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*${baseUnit})?\\s*${rangeSep}\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${baseUnit}` +
			`|${denomPattern}\\s*${perWords}\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${baseUnit}`;

		rangeRegex = new RegExp(`(?:${suffixPart}|${prefixPart})`, 'g');
	} else {
		const escapedUnit = escapeRe(normUnit);
		const per10aSuffix = '(?:\\/10a)?';

		rangeRegex = new RegExp(
			`(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*${escapedUnit}${per10aSuffix}${notPerPrefix})?\\s*${rangeSep}\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*${escapedUnit}${per10aSuffix}${notPerPrefix}` +
			`|(?<![\\d.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*${escapedUnit}${per10aSuffix}${notPerPrefix}`,
			'g'
		);
	}

	const findMatches = (normTargetText) => {
		const hits = [];
		rangeRegex.lastIndex = 0;
		let match;
		while ((match = rangeRegex.exec(normTargetText)) !== null) {
			const minStr = match[1] ?? match[4];
			const maxStr = match[2] ?? match[5];
			const singleStr = match[3] ?? match[6];

			let isHit = false;
			if (minStr !== undefined && maxStr !== undefined) {
				const min = parseFloat(minStr.replace(/,/g, ''));
				const max = parseFloat(maxStr.replace(/,/g, ''));
				isHit = searchVal >= min && searchVal <= max;
			} else if (singleStr !== undefined) {
				const val = parseFloat(singleStr.replace(/,/g, ''));
				isHit = searchVal === val;
			}

			if (isHit) {
				hits.push([match.index, match.index + match[0].length]);
			}
		}
		return hits;
	};

	return {
		test(normTargetText) {
			return findMatches(normTargetText).length > 0;
		},
		findMatches
	};
}

//IndexedDB を削除
//const DBDeleteRequest = window.indexedDB.deleteDatabase('fileCacheDB');

// IndexedDBを開く関数
function openDB(dbName) {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(dbName, 1);
		
		request.onupgradeneeded = (event) => {
			const db = event.target.result;
			if (!db.objectStoreNames.contains('files')) {
				db.createObjectStore('files', { keyPath: 'fileName' });
			}
		};
		
		request.onsuccess = (event) => {
			resolve(event.target.result);
		};
		
		request.onerror = (event) => {
			reject(event.target.error);
		};
	});
}

// ===== ファイルハンドル キャッシュ（IndexedDB）=====
// localStorage キャッシュ（例: mob-pa-rec の pestRecData:xxx）と「同一キー」で対にして保存する。
// ハンドルは FileSystemFileHandle をそのまま structured clone で格納できる。
// localStorage 側のキャッシュを削除する際は、必ず同じキーのハンドルも deleteCachedFileHandle() で削除すること
// （放置するとハンドルキャッシュだけが増え続けるため）。
const handleDbName = 'fileHandleDB';
const handleStoreName = 'handles';

function openHandleDB() {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(handleDbName, 1);
		request.onupgradeneeded = (event) => {
			const db = event.target.result;
			if (!db.objectStoreNames.contains(handleStoreName)) {
				db.createObjectStore(handleStoreName, { keyPath: 'key' });
			}
		};
		request.onsuccess = (event) => resolve(event.target.result);
		request.onerror = (event) => reject(event.target.error);
	});
}

// ファイルハンドルをキャッシュに保存
async function putCachedFileHandle(cacheKey, handle, fileName = '') {
	if (!cacheKey || !handle) return;
	try {
		const hdb = await openHandleDB();
		await new Promise((resolve, reject) => {
			const tx = hdb.transaction(handleStoreName, 'readwrite');
			tx.objectStore(handleStoreName).put({
				key: cacheKey,
				handle,
				fileName: fileName || handle.name || '',
				savedAt: Date.now()
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		hdb.close();
	} catch (err) {
		console.warn('[handleCache] 保存に失敗しました:', err);
	}
}

// キャッシュからファイルハンドルを取得。expectedFileName を指定した場合は
// 保存時とファイル名が一致する場合のみ返す（単一スロットキーの取り違え防止）
async function getCachedFileHandle(cacheKey, expectedFileName = '') {
	if (!cacheKey) return null;
	try {
		const hdb = await openHandleDB();
		const record = await new Promise((resolve, reject) => {
			const tx = hdb.transaction(handleStoreName, 'readonly');
			const req = tx.objectStore(handleStoreName).get(cacheKey);
			req.onsuccess = () => resolve(req.result || null);
			req.onerror = () => reject(req.error);
		});
		hdb.close();
		if (!record || !record.handle) return null;
		if (expectedFileName && record.fileName && record.fileName !== expectedFileName) return null;
		return record.handle;
	} catch (err) {
		console.warn('[handleCache] 取得に失敗しました:', err);
		return null;
	}
}

// キャッシュからファイルハンドルを削除（localStorage キャッシュ削除と必ず連動させること）
async function deleteCachedFileHandle(cacheKey) {
	if (!cacheKey) return;
	try {
		const hdb = await openHandleDB();
		await new Promise((resolve, reject) => {
			const tx = hdb.transaction(handleStoreName, 'readwrite');
			tx.objectStore(handleStoreName).delete(cacheKey);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
		hdb.close();
	} catch (err) {
		console.warn('[handleCache] 削除に失敗しました:', err);
	}
}

// キャッシュ済みファイルハンドルを全件取得（ハンドル一覧ツール用）
async function getAllCachedFileHandles() {
	try {
		const hdb = await openHandleDB();
		const records = await new Promise((resolve, reject) => {
			const tx = hdb.transaction(handleStoreName, 'readonly');
			const req = tx.objectStore(handleStoreName).getAll();
			req.onsuccess = () => resolve(req.result || []);
			req.onerror = () => reject(req.error);
		});
		hdb.close();
		return records;
	} catch (err) {
		console.warn('[handleCache] 一覧取得に失敗しました:', err);
		return [];
	}
}

// ハンドルが「上書き書き込み可能」な状態か確認し、失効していれば再要求する。
// requestPermission() はユーザー操作（保存ボタンのクリックなど）の文脈内で呼び出すこと。
async function ensureFileHandleWritePermission(handle) {
	if (!handle || typeof handle.queryPermission !== 'function') return false;
	try {
		let permission = await handle.queryPermission({ mode: 'readwrite' });
		if (permission !== 'granted') {
			permission = await handle.requestPermission({ mode: 'readwrite' });
		}
		return permission === 'granted';
	} catch (err) {
		console.warn('[handleCache] 書き込み許可の取得に失敗しました:', err);
		return false;
	}
}

// IndexedDBからファイルのメタデータを取得
async function getLocalFile(db, fileName) {
	return new Promise((resolve, reject) => {
		const transaction = db.transaction('files', 'readonly');
		const store = transaction.objectStore('files');
		const request = store.get(fileName);
		
		request.onsuccess = () => {
			resolve(request.result); // { fileName, blob, timestamp } または undefined
		};
		
		request.onerror = () => {
			reject(request.error);
		};
	});
}

// IndexedDBにファイルを保存（Blob -> 失敗時 Base64 にフォールバック）
async function saveFileToDB(db, fileName, blob, timestamp) {
	// 最初に通常のBlobとして保存を試みる
	try {
		await new Promise((resolve, reject) => {
			const transaction = db.transaction('files', 'readwrite');
			const store = transaction.objectStore('files');
			// Blobをそのまま保存
			const request = store.put({ fileName, blob, timestamp }); 
			
			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
		console.log(`[IndexedDB] ${fileName} saved as Blob.`);
	} catch (error) {
		// Blob保存が失敗した場合（SafariのDOMExceptionを想定）
		console.warn(`[IndexedDB] Failed to save ${fileName} as Blob. Retrying with Base64. Error:`, error);
		
		// Base64に変換してリトライ
		const base64String = await new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onloadend = () => resolve(reader.result);
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob); // Data URL (Base64) 形式で読み込む
		});

		// Base64文字列として保存
		await new Promise((resolve, reject) => {
			// 注意: このとき、キー 'blob' の代わりに 'base64String' など別のキーで保存するか、
			// 全てのブラウザで Base64 を使う場合は単に 'blob' に Base64 を保存するかの判断が必要です。
			// 互換性を考慮し、ここでは **'blob' キーに Base64 文字列を保存**し、
			// 読み出し側で 'blob' の中身をチェックして復元します。
			const transaction = db.transaction('files', 'readwrite');
			const store = transaction.objectStore('files');
			// Blobの代わりにBase64文字列を保存
			const request = store.put({ fileName, blob: base64String, timestamp }); 
			
			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error);
		});
		console.log(`[IndexedDB] ${fileName} saved as Base64 (fallback).`);
	}
}

let updateJsonPromise = null;

// update.json から対象ファイルのタイムスタンプを取得（同時呼び出しは1回のfetchを共有）
async function getUpdateJsonTimestamp(fileName, timeout = 3000) {
	if (!updateJsonPromise) {
		const controller = new AbortController();
		const id = setTimeout(() => controller.abort(), timeout);

		updateJsonPromise = (async () => {
			try {
				const res = await fetch(`${datdir}update.json?t=${Date.now()}`, {
					cache: 'no-store',
					signal: controller.signal
				});
				if (!res.ok) return null;
				return await res.json();
			} catch (error) {
				console.warn('[getUpdateJsonTimestamp] Could not fetch update.json, will fallback to GitHub API.', error);
				return null;
			} finally {
				clearTimeout(id);
			}
		})();
	}

	const data = await updateJsonPromise;
	// 取得に失敗した場合は次回リトライできるようキャッシュをクリア
	if (!data) {
		updateJsonPromise = null;
		return null;
	}

	const ts = data[fileName];
	return typeof ts === 'string' && ts ? ts : null;
}

// サーバーからタイムスタンプを取得
async function getServerTimestamp(serverUrl, timeout = 3000) {

	const controller = new AbortController();
	const id = setTimeout(() => controller.abort(), timeout);

	try {
		if (serverUrl.includes('raw.githubusercontent.com')) {
			// GitHub APIを使用して、ZIPファイル自体の最新コミット日時を取得
			// URL例: https://raw.githubusercontent.com/user/repo/main/path/to/file
			// API例: https://api.github.com/repos/user/repo/commits?path=path/to/file&page=1&per_page=1
			const parts = serverUrl.replace('https://raw.githubusercontent.com/', '').split('/');
			const [owner, repo, branch, ...pathParts] = parts;
			const filePath = pathParts.join('/');

			const apiUrl = `https://api.github.com/repos/${owner}/${repo}/commits?path=${filePath}&sha=${branch}&per_page=1`;
			
			const response = await fetch(apiUrl, { cache: 'no-cache', signal: controller.signal });
			if (response.ok) {
				const commits = await response.json();
				if (commits && commits.length > 0) {
					return commits[0].commit.committer.date; // ISO 8601形式 (e.g. 2023-10-01T12:00:00Z)
				}
			}
		} else {
			// 通常のHTTP HEADリクエスト
			let response = await fetch(serverUrl, { method: 'HEAD', cache: 'no-cache', signal: controller.signal });
			if (response.ok) {
				return response.headers.get('Last-Modified');
			}
		}
	} catch (error) {
		console.warn(`[getServerTimestamp] Could not get timestamp for ${serverUrl}.`, error);
		// エラー時は null を返す
	} finally {
		clearTimeout(id);
	}
	return null;
}

// バックグラウンドでダウンロード中のタスクを管理（fileName -> AbortController）
const bgControllers = new Map();
const bgNotifiedFiles = [];

// パターンB: バックグラウンド取得中の案内バナー（中止ボタン付き）
function showBgDownloadingBanner() {
	const bannerId = 'bg-db-update-banner';
	const existing = document.getElementById(bannerId);
	if (existing && existing.dataset.state === 'downloading') return;
	existing?.remove();

	const banner = document.createElement('div');
	banner.id = bannerId;
	banner.dataset.state = 'downloading';
	banner.style.cssText = [
		'position: fixed',
		'bottom: 16px',
		'right: 16px',
		'z-index: 10000',
		'background: #1f3e92',
		'color: #fff',
		'padding: 12px 16px',
		'border-radius: 8px',
		'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3)',
		'font-size: 13px',
		'line-height: 1.5',
		'max-width: 340px',
		'display: flex',
		'flex-direction: column',
		'gap: 8px'
	].join(';');

	banner.innerHTML = `
		<div>
			<strong>⏳ 保存DBで起動しました</strong><br>
			<span style="font-size: 12px; opacity: 0.9;">通信が混雑しているため、裏側で最新データを取得中です...</span>
		</div>
		<div style="display: flex; justify-content: flex-end; gap: 8px;">
			<button type="button" id="bg-banner-abort" style="background: transparent; color: #fff; border: 1px solid rgba(255,255,255,0.6); padding: 4px 12px; border-radius: 4px; cursor: pointer;">取得を中止</button>
		</div>
	`;

	document.body.appendChild(banner);
	banner.querySelector('#bg-banner-abort').addEventListener('click', () => {
		for (const ctrl of bgControllers.values()) {
			ctrl.abort();
		}
		bgControllers.clear();
		bgNotifiedFiles.length = 0;
		banner.remove();
	});
}

// パターンB完了: バックグラウンド完了通知バナーを表示
function showBgUpdateCompleteBanner(fileNames) {
	const bannerId = 'bg-db-update-banner';
	document.getElementById(bannerId)?.remove();

	const banner = document.createElement('div');
	banner.id = bannerId;
	banner.dataset.state = 'completed';
	banner.style.cssText = [
		'position: fixed',
		'bottom: 16px',
		'right: 16px',
		'z-index: 10000',
		'background: #1f3e92',
		'color: #fff',
		'padding: 12px 16px',
		'border-radius: 8px',
		'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3)',
		'font-size: 13px',
		'line-height: 1.5',
		'max-width: 340px',
		'display: flex',
		'flex-direction: column',
		'gap: 8px'
	].join(';');

	banner.innerHTML = `
		<div>
			<strong>✅ 最新データベースの取得が完了しました</strong><br>
			<span style="font-size: 12px; opacity: 0.9;">対象: ${fileNames.join(', ')}<br>次回起動時または再読み込みで反映されます。</span>
		</div>
		<div style="display: flex; justify-content: flex-end; gap: 8px;">
			<button type="button" id="bg-banner-close" style="background: transparent; color: #fff; border: 1px solid rgba(255,255,255,0.5); padding: 4px 10px; border-radius: 4px; cursor: pointer;">閉じる</button>
			<button type="button" id="bg-banner-reload" style="background: #fff; color: #1f3e92; border: none; padding: 4px 12px; border-radius: 4px; font-weight: bold; cursor: pointer;">今すぐ再読込</button>
		</div>
	`;

	document.body.appendChild(banner);
	banner.querySelector('#bg-banner-close').addEventListener('click', () => banner.remove());
	banner.querySelector('#bg-banner-reload').addEventListener('click', () => location.reload());
}

// パターンA: 完全オフライン・更新確認不可時の控えめな案内バナー
function showOfflineFallbackBanner(fileNames) {
	if (document.getElementById('bg-db-update-banner')) return;

	const banner = document.createElement('div');
	banner.id = 'bg-db-update-banner';
	banner.dataset.state = 'offline';
	banner.style.cssText = [
		'position: fixed',
		'bottom: 16px',
		'right: 16px',
		'z-index: 10000',
		'background: #444',
		'color: #fff',
		'padding: 10px 14px',
		'border-radius: 8px',
		'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3)',
		'font-size: 12px',
		'line-height: 1.5',
		'max-width: 320px',
		'display: flex',
		'align-items: center',
		'justify-content: space-between',
		'gap: 12px'
	].join(';');

	banner.innerHTML = `
		<span>⚠️ 通信制限のため保存DBを使用中<br><small style="opacity: 0.85;">(${fileNames.join(', ')})</small></span>
		<button type="button" id="bg-banner-close" style="background: transparent; color: #fff; border: 1px solid rgba(255,255,255,0.5); padding: 3px 8px; border-radius: 4px; cursor: pointer; flex-shrink: 0;">閉じる</button>
	`;

	document.body.appendChild(banner);
	banner.querySelector('#bg-banner-close').addEventListener('click', () => banner.remove());
}

// サーバーからファイルをダウンロード
async function fetchFile(serverUrl, timeout = 60000, autoClose = true, isSilent = () => false, externalController = null) {

	const controller = externalController || new AbortController();
	const id = setTimeout(() => controller.abort(), timeout);

	try {
		// 1. まず HEAD リクエストでファイルサイズと Range サポートを確認
		const headResponse = await fetch(serverUrl, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
		const contentLength = headResponse.headers.get('Content-Length');
		const acceptRanges = headResponse.headers.get('Accept-Ranges');
		const total = contentLength ? parseInt(contentLength, 10) : 0;
		const fileName = serverUrl.split('/').pop();

		// 2. 大きなファイル(1MB以上)かつサーバーが Range をサポートしている場合は分割ダウンロード
		const CHUNK_SIZE = 1 * 1024 * 1024; // 1MB 単位
		if (total > CHUNK_SIZE && acceptRanges === 'bytes') {
			try {
				console.log(`[fetchFile] Starting chunked download for ${fileName} (${(total / 1024 / 1024).toFixed(2)} MB)`);
				const chunks = [];
				let loaded = 0;

				for (let start = 0; start < total; start += CHUNK_SIZE) {
					const end = Math.min(start + CHUNK_SIZE - 1, total - 1);
					let retryCount = 0;
					const maxRetries = 3;

					while (retryCount < maxRetries) {
						try {
							const chunkResponse = await fetch(serverUrl, {
								headers: { Range: `bytes=${start}-${end}` },
								cache: 'no-store',
								signal: controller.signal
							});

							if (!chunkResponse.ok && chunkResponse.status !== 206) {
								throw new Error(`Chunk fetch failed: ${chunkResponse.status}`);
							}

							const reader = chunkResponse.body.getReader();
							const chunkParts = [];
							let chunkLoaded = 0;

							while (true) {
								const { done, value } = await reader.read();
								if (done) break;
								chunkParts.push(value);
								chunkLoaded += value.length;

								// サイレントモードでなければ進捗率を表示
								if (!isSilent()) {
									const currentTotalLoaded = loaded + chunkLoaded;
									const percent = Math.floor((currentTotalLoaded / total) * 100);
									waiting(true, `ダウンロード中: ${fileName} ${percent}%`);
								}
							}

							chunks.push(...chunkParts);
							loaded += chunkLoaded;
							break; // 成功したらリトライループを抜ける
						} catch (e) {
							if (e.name === 'AbortError') throw e;
							retryCount++;
							console.warn(`[fetchFile] Retry ${retryCount}/${maxRetries} for chunk ${start}-${end}`, e);
							if (retryCount === maxRetries) throw e;
							await new Promise(r => setTimeout(r, 1000 * retryCount)); // 指数バックオフ的な待機
						}
					}
				}
				return { 
					blob: new Blob(chunks, { type: 'application/zip' }), 
					lastModified: headResponse.headers.get('Last-Modified') 
				};
			} catch (chunkError) {
				if (chunkError.name === 'AbortError') throw chunkError;
				console.warn(`[fetchFile] Chunked download failed for ${fileName}. Falling back to standard download.`, chunkError);
			}
		}

		// 3. 小さいファイル、Range 非対応、または分割ダウンロードに失敗した場合は通常のストリームダウンロード
		let response = await fetch(serverUrl, { cache: 'no-store', signal: controller.signal });
		if (!response.ok) throw new Error(`Failed to download file: ${response.status}`);

		let blob;
		if (response.body) {
			const reader = response.body.getReader();
			const chunks = [];
			let loaded = 0;

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				chunks.push(value);
				loaded += value.length;
				if (!isSilent()) {
					if (total > 0) {
						const percent = Math.floor((loaded / total) * 100);
						waiting(true, `ダウンロード中: ${fileName} ${percent}%`);
					} else {
						waiting(true, `ダウンロード中: ${fileName} ${(loaded / 1024).toFixed(0)}KB`);
					}
				}
			}
			blob = new Blob(chunks);
		} else {
			blob = await response.blob();
		}

		// 9バイト問題対策
		if (blob.size < 22) {
			const text = await blob.text();
			throw new Error(`Invalid file content (too small): ${text}`);
		}
		return { blob, lastModified: response.headers.get('Last-Modified') };
	} catch (error) {
		if (error.name === 'AbortError') {
			throw new Error(`ダウンロードが中止またはタイムアウトしました (${timeout / 1000}秒)`);
		}
		throw error;
	} finally {
		clearTimeout(id);
		if (autoClose && !isSilent()) waiting(false);
	}
}

// タイムスタンプを比較（文字列をDateに変換して比較）
function isServerNewer(serverTimestamp, localTimestamp) {
	if (!localTimestamp) return true; // ローカルにない場合、新しいとみなす
	const serverDate = new Date(serverTimestamp);
	const localDate = new Date(localTimestamp);
	return serverDate > localDate;
}

// IndexedDB から取得したデータ（Blob または Base64文字列）を正規の Blob に復元する内部ヘルパー
function restoreBlob(storedData) {
	if (typeof storedData === 'string' && storedData.startsWith('data:')) {
		const parts = storedData.split(',');
		const mime = parts[0].match(/:(.*?);/)[1];
		const base64 = parts[1];
		const binary = atob(base64);
		const uint8Array = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			uint8Array[i] = binary.charCodeAt(i);
		}
		return new Blob([uint8Array], { type: mime });
	}
	return storedData;
}

// 単一 DB ファイルの URL フェッチまたは IndexedDB からのロード
async function fetchOrLoadFile(db, fileName, serverUrl, autoClose = true) {
	// --- セッションストレージによるチェックスキップ ---
	const sessionKey = `fetchStatus_${fileName}`;
	const sessionStatus = sessionStorage.getItem(sessionKey);
	
	if (sessionStatus) {
		try {
			const { isFallback } = JSON.parse(sessionStatus);
			const localFile = await getLocalFile(db, fileName);
			if (localFile && localFile.blob) {
				const storedData = restoreBlob(localFile.blob);
				if (storedData) {
					console.log(`[fetchOrLoadFile] Session hit for ${fileName}. Using cache without check (isFallback: ${isFallback})`);
					return { blob: storedData, fileName, isFallback, isBackground: false };
				}
			}
		} catch (e) {
			console.warn(`[fetchOrLoadFile] Failed to restore from session for ${fileName}:`, e);
		}
	}

	let localFile = null;
	let isCorrupted = true;
	try {
		// 先にローカルファイルをチェック
		try {
			localFile = await getLocalFile(db, fileName);
		} catch (e) {
			console.warn(`Failed to load local file ${fileName}:`, e);
		}

		// ローカルファイルが存在しない、または blob プロパティが欠損している場合は「破損・欠損」とみなす
		isCorrupted = !localFile || !localFile.blob;

		// 有効なキャッシュがある場合はタイムアウトを短く(2s)、なければ長め(3s)に設定
		const tsTimeout = !isCorrupted ? 2000 : 3000;
		let serverTimestamp = null;

		// 1. まず ${datdir}update.json から取得を試みる（datdir 配下のファイルのみ）
		if (serverUrl.startsWith(datdir)) {
			serverTimestamp = await getUpdateJsonTimestamp(fileName, tsTimeout);
		}

		// 2. update.json が無い・該当キーが無い・取得失敗時は従来の GitHub API / HEAD にフォールバック
		if (serverTimestamp === null) {
			try {
				serverTimestamp = await getServerTimestamp(serverUrl, tsTimeout);
			} catch (e) {
				// タイムスタンプ取得失敗は許容する
			}
		}
		
		// サーバーのタイムスタンプ取得に失敗（タイムアウト含む）し、かつ有効なキャッシュがある場合は即座に返す（パターンA）
		if (serverTimestamp === null && !isCorrupted) {
			console.log(`[fetchOrLoadFile] Timestamp fetch failed/timed out for ${fileName}. Using existing cache.`);
			const storedData = restoreBlob(localFile.blob);
			if (storedData) {
				sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: true }));
				return { blob: storedData, fileName, isFallback: true, isBackground: false };
			}
		}

		// ダウンロード要否判定
		const shouldDownload = isCorrupted || (serverTimestamp !== null && isServerNewer(serverTimestamp, localFile.timestamp));

		if (shouldDownload) {
			console.log(`${fileName} is outdated, missing, or corrupted. Downloading...`);

			// キャッシュが無い（初回）場合は、従来通り最大60秒待ってダウンロード
			if (isCorrupted) {
				const result = await fetchFile(serverUrl, 60000, autoClose);
				const blob = result.blob;
				const newTimestamp = serverTimestamp || result.lastModified;
				try {
					await saveFileToDB(db, fileName, blob, newTimestamp);
				} catch (e) {
					console.warn(`Failed to save ${fileName} to IndexedDB:`, e);
				}
				sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: false }));
				return { blob, fileName, isFallback: false, isBackground: false };
			}

			// --- キャッシュがある場合: 8秒までは起動待ちし、超過したらキャッシュ起動＋裏で継続（パターンB） ---
			let isBackgroundMode = false;
			let bgTask = null;

			if (!bgControllers.has(fileName)) {
				const controller = new AbortController();
				bgControllers.set(fileName, controller);

				bgTask = (async () => {
					let savedSuccess = false;
					try {
						const result = await fetchFile(serverUrl, 60000, false, () => isBackgroundMode, controller);
						const newTimestamp = serverTimestamp || result.lastModified;
						const targetDb = isBackgroundMode ? await openDB('fileCacheDB') : db;
						try {
							await saveFileToDB(targetDb, fileName, result.blob, newTimestamp);
							savedSuccess = true;
							console.log(`[Background] ${fileName} saved to IndexedDB.`);
						} finally {
							if (isBackgroundMode && targetDb) targetDb.close();
						}
						return result.blob;
					} finally {
						bgControllers.delete(fileName);
						if (isBackgroundMode) {
							if (savedSuccess) {
								sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: false }));
								bgNotifiedFiles.push(fileName);
							}
							// 進行中のバックグラウンド取得がすべて終了したタイミングの処理
							if (bgControllers.size === 0) {
								if (bgNotifiedFiles.length > 0) {
									const completedList = bgNotifiedFiles.splice(0, bgNotifiedFiles.length);
									showBgUpdateCompleteBanner(completedList);
								} else {
									// 全件失敗・中止された場合は「取得中」バナーを消去
									const banner = document.getElementById('bg-db-update-banner');
									if (banner && banner.dataset.state === 'downloading') {
										banner.remove();
									}
								}
							}
						}
					}
				})();
			}

			if (bgTask) {
				const FRONTEND_WAIT_MS = 8000; // 表で待つ上限（8秒）
				let waitTimer;
				const timeoutPromise = new Promise(resolve => {
					waitTimer = setTimeout(() => resolve('TIMEOUT'), FRONTEND_WAIT_MS);
				});

				const raceResult = await Promise.race([
					bgTask.then(blob => ({ status: 'DONE', blob })),
					timeoutPromise
				]);
				clearTimeout(waitTimer);

				if (raceResult !== 'TIMEOUT' && raceResult.status === 'DONE') {
					// 8秒以内に完了した場合: 最新データでそのまま起動
					sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: false }));
					return { blob: raceResult.blob, fileName, isFallback: false, isBackground: false };
				}

				// 8秒を超過した場合: サイレントなバックグラウンド継続モードへ移行
				isBackgroundMode = true;
				bgTask.catch(err => console.warn(`[Background] Stopped/Failed for ${fileName}:`, err));
				console.log(`[fetchOrLoadFile] ${fileName} exceeded ${FRONTEND_WAIT_MS}ms. Starting with cache while continuing download in background.`);
			}

			// 既存キャッシュを使って即座に起動（パターンB）
			const storedData = restoreBlob(localFile.blob);
			if (!storedData) throw new Error('Stored data is empty');
			sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: true }));
			return { blob: storedData, fileName, isFallback: true, isBackground: true };
		} else {
			console.log(`${fileName} is up-to-date. Loading from local.`);
			const storedData = restoreBlob(localFile.blob);
			if (!storedData) throw new Error('Stored data is empty');

			sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: false }));
			return { blob: storedData, fileName, isFallback: false, isBackground: false };
		}
	} catch (error) {
		console.warn(`[fetchOrLoadFile] Error for ${fileName}:`, error);

		// ダウンロードに失敗した場合の最終手段として、既存のローカルキャッシュがあればそれを使用
		if (!isCorrupted) {
			console.log(`[fetchOrLoadFile] Using local cache for ${fileName} as a last resort.`);
			const storedData = restoreBlob(localFile.blob);
			if (storedData) {
				sessionStorage.setItem(sessionKey, JSON.stringify({ isFallback: true }));
				return { blob: storedData, fileName, isFallback: true, isBackground: false };
			}
		}

		// ローカルキャッシュもなければ、最終的にエラーを投げる
		throw error;
	}
}

//PHP preg_quote 相当
function preg_quote (str, delimiter) {
	return (str + '').replace(new RegExp('[.\\\\+*?\\[\\^\\]$(){}=!<>|:\\' + (delimiter || '') + '-]', 'g'), '\\$&');
}

//PHP str_replace 相当(毎回全文字置換)
function replaceArray(find, replace, str) {
	var replaceString = str;
	for (var i = 0; i < find.length; i++) {
		//replaceString = replaceString.replaceAll(find[i], Array.isArray(replace) ? replace[i] : replace);
		replaceString = replaceString.replaceAll(find[i], replace[i]);
	}
	return replaceString;
};

// 修正版: Mapを使って1文字ずつ置換し、空文字置換に対応
/*
function replaceArray(find, replace, str) {
	const replaceMap = new Map();
	for (let i = 0; i < find.length; i++) {
		replaceMap.set(find[i], replace[i]);
	}
	return Array.from(str).reduce((result, char) => {
		const replacement = replaceMap.get(char);
		// replacementがundefinedならcharをそのまま追加、''なら追加しない
		return result + (replacement !== undefined ? replacement : char);
	}, '');
}
*/

// 全角英数→半角変換
String.prototype.toHan = function() {
	return this.replace(/[！-～]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xFEE0)).replace(/　/g, " ");
}

// フィルターテキストノーマライズ
function strNormalize(str, sp = ' ') {
	const toHira = romajiConv.toHiragana;
	//return toHira(str.toHan().trim()).toHan().toLowerCase().replace(/[()[\]]/g, '\\$&').replace(/\s+/g, sp);
	return toHira(str.toHan().trim()).toHan().toLowerCase().replace(/\s+/g, sp);
}

// 全角カタカナ→全角ひらがな変換
function toHiragana(str) {
	// 全角カタカナと全角ひらがなのコードポイントの差分を計算します。
	// 'ァ' (\u30a1) と 'ぁ' (\u3041) のコードポイントの差は 96 です。
	const OFFSET = '\u30a1'.charCodeAt(0) - '\u3041'.charCodeAt(0);

	// 文字列を一文字ずつ処理し、変換を行います。
	const convertedString = Array.from(str).map(char => {
		const code = char.charCodeAt(0);

		// 全角カタカナの範囲 (\u30a1 から \u30f6) をチェックします。
		// \u30a1-\u30f3: 全角カタカナの ァ-ン: ここで終わるなら <= 0x30f3 とする(sjis 用)
		// \u30f4-\u30f6: ヴヵヶ: utf8 は対応する全角ひらがながあるので、<= 0x30f6 のまま
		if (code >= 0x30a1 && code <= 0x30f6) {
			// カタカナのコードポイントから OFFSET を引くことで、対応するひらがなのコードポイントになります。
			const hiraganaCode = code - OFFSET;
			return String.fromCharCode(hiraganaCode);
		}

		// カタカナ以外の文字はそのまま返します。
		return char;
	}).join('');

	return convertedString;
}

const strconvCache = new Map();
const STRCONV_CACHE_LIMIT = 2000;
let lastStrconvKey = '';
let lastStrconvVal = '';

// 1. fromVague / toVague から ',' を削除
const fromVague = [
	'ゔ','ぢ','づ','ぱ','ぴ','ぷ','ぺ','ぽ','ゃ','ゅ','ょ','ゎ',
	'ぁ','ぃ','ぅ','ぇ','ぉ','ゕ','ゖ','っ',' ','-','ー'
];
const toVague = [
	'ぶ','じ','ず','ば','び','ぶ','べ','ぼ','や','ゆ','よ','わ',
	'あ','い','う','え','お','か','け','','','',''
];

// 2. fromRegex / toRegex からも ',' を削除
const fromRegex = [
	'ゔ','ぢ','づ','ぱ','ぴ','ぷ','ぺ','ぽ',' ','-','ー','－',
	'ぁ','ぃ','ぅ','ぇ','ぉ','ゕ','ゖ','っ','ゃ','ゅ','ょ','ゎ',
	'ば','び','べ','ぼ','は','ひ','へ','ほ'
];
const toRegex = [
	'ぶ','じ','ず','ば','び','ぶ','べ','ぼ','','','','',
	'あ','い','う','え','お','か','け','','や','ゆ','よ','わ',
	'(ば|ぶあ)','(び|ぶい)','(べ|ぶえ)','(ぼ|ぶお)','(は|ふあ)','(ひ|ふい)','(へ|ふえ)','(ほ|ふお)'
];


// strconv 用正規表現定数
const RE_24_COMMA = /2,(4-(?:D|PA))/gi; // 3. 2,4-D と 2,4-PA のカンマ除去用正規表現を追加
const RE_OPT_VR = /[vr]/;
const RE_OPT_CVR = /[cvr]/;
const RE_OPT_KVR = /[kvr]/;
const RE_TSU = /つ(?!$)/g;
const RE_FUBU = /([ふぶ])(?![あいえお])/g;
const RE_META_ALPHA = /\\([A-Za-z])/g;
const RE_CHAR_CLASS = /\[(?:\\.|[^\\\]])*\]/g;
const RE_HYPHEN = /-/g;
const RE_STASH_RESTORE = /\uE000(\d+)\uE001/g;

function strconv(str, opt = 'v', escapeMeta = false) {
	if (str === null || str === '') return '';

	const optLower = opt.toLowerCase();
	const metaFlag = escapeMeta ? '1' : '0';
	const cacheKey = `${optLower}\0${metaFlag}\0${str}`;

	if (cacheKey === lastStrconvKey) {
		return lastStrconvVal;
	}

	const cached = strconvCache.get(cacheKey);
	if (cached !== undefined) {
		lastStrconvKey = cacheKey;
		lastStrconvVal = cached;
		return cached;
	}

	let res = str;

	const escapedTokens = [];
	const stash = (token) => {
		const idx = escapedTokens.length;
		escapedTokens.push(token);
		return `\uE000${idx}\uE001`;
	};

	if (escapeMeta) {
		res = res.replace(RE_META_ALPHA, (match) => stash(match));
		res = res.replace(RE_CHAR_CLASS, (charClass) => {
			return charClass.replace(RE_HYPHEN, () => stash('-'));
		});
	}

	if (RE_OPT_VR.test(optLower)) res = res.toHan().replace(RE_24_COMMA, '2$1');
	if (RE_OPT_CVR.test(optLower)) res = res.toUpperCase();
	if (RE_OPT_KVR.test(optLower)) res = toHiragana(res);
	if ((optLower.indexOf('v') >= 0) && (optLower.indexOf('r') < 0)) res = replaceArray(fromVague, toVague, res);
	if (optLower.indexOf('r') >= 0) {
		res = replaceArray(fromRegex, toRegex, res);
		res = res.replace(RE_TSU, 'つ?');
		res = res.replace(RE_FUBU, '$1ゆ?');
	}

	if (escapeMeta && escapedTokens.length > 0) {
		res = res.replace(RE_STASH_RESTORE, (_, idx) => escapedTokens[Number(idx)]);
	}

	if (strconvCache.size >= STRCONV_CACHE_LIMIT) {
		strconvCache.delete(strconvCache.keys().next().value);
	}
	strconvCache.set(cacheKey, res);

	lastStrconvKey = cacheKey;
	lastStrconvVal = res;
	return res;
}

const regexpCache = new Map();
const REGEXP_CACHE_LIMIT = 200; // メモリ肥大化防止の上限
function _regexp(pattern, target, opt = 'v') {
	if (target === null || target === '' || pattern === null) return false;

	let optr = opt.toLowerCase();
	if (optr.indexOf('v') >= 0) optr = 'r';

	const cacheKey = `${optr}\0${pattern}`;
	let re = regexpCache.get(cacheKey);

	if (!re) {
		re = new RegExp(strconv(pattern, optr, true));
		if (regexpCache.size >= REGEXP_CACHE_LIMIT) {
			// 上限に達したら一番古いエントリを削除（簡易FIFO）
			const firstKey = regexpCache.keys().next().value;
			regexpCache.delete(firstKey);
		}
		regexpCache.set(cacheKey, re);
	}

	return re.test(strconv(target, opt));
}

function extnum(pattern, target, def = 0) {
	var r = def;
	if (target === null) target = '';
	const res = [...target.matchAll(new RegExp(`([\+\-]?[0-9]+(\.[0-9]+([Ee][\+\-]?[0-9]+)?)?)\s*(${pattern})`, 'g'))];
	if (res.length > 0) r = parseFloat(res[0][1]);
	return r;
}

/**
 * SQLiteのLIKE演算子（%のみ）と等価なロジック
 * @param {string} value - 比較対象のカラム値
 * @param {string[]} patterns - パターンの配列
 * @returns {boolean} - いずれかのパターンに一致すればtrue
 */
function likeInCore(value, patterns) {
	if (value === null || typeof value !== 'string' || !Array.isArray(patterns)) return false;

	for (const pattern of patterns) {
		if (pattern === null || typeof pattern !== 'string') continue;

		if (!pattern.includes('%')) {
			if (value === pattern) return true;
		} else if (pattern.endsWith('%') && !pattern.substring(0, pattern.length - 1).includes('%')) {
			if (value.startsWith(pattern.substring(0, pattern.length - 1))) return true;
		} else if (pattern.startsWith('%') && !pattern.substring(1).includes('%')) {
			if (value.endsWith(pattern.substring(1))) return true;
		} else if (pattern.startsWith('%') && pattern.endsWith('%') && pattern.lastIndexOf('%') === pattern.length - 1) {
			if (value.includes(pattern.substring(1, pattern.length - 1))) return true;
		}
	}
	return false;
}

// 共通の JSON 配列キャッシュ付き照合ヘルパー
const jsonPatternCache = new Map();
const JSON_CACHE_LIMIT = 50;
function likeInJson(value, jsonOrPattern) {
	if (value === null || jsonOrPattern === null || typeof jsonOrPattern !== 'string') return false;

	let patterns = jsonPatternCache.get(jsonOrPattern);
	if (!patterns) {
		try {
			const parsed = JSON.parse(jsonOrPattern);
			patterns = Array.isArray(parsed) ? parsed : [jsonOrPattern];
		} catch (e) {
			patterns = [jsonOrPattern];
		}
		if (jsonPatternCache.size >= JSON_CACHE_LIMIT) {
			jsonPatternCache.delete(jsonPatternCache.keys().next().value);
		}
		jsonPatternCache.set(jsonOrPattern, patterns);
	}

	return likeInCore(value, patterns);
}

// スカラー：d_concat
function dConcatCore(con, args) {
	if (con === null) return null;
	let res = '';
	let first = true;
	let hasNonNull = false;

	for (const arg of args) {
		if (arg === null) continue;
		hasNonNull = true;
		if (arg === '') continue;
		res += first ? arg : con + arg;
		first = false;
	}
	return hasNonNull ? res : null;
}

// スカラー：n_concat
function nConcatCore(con, args) {
	if (con === null) return null;
	if (con === '') return dConcatCore('', args);

	const set = new Set();
	let hasNonNull = false;

	for (const arg of args) {
		if (arg === null) continue;
		hasNonNull = true;
		if (arg === '') continue;
		const str = String(arg);
		if (str.includes(con)) {
			for (const s of str.split(con)) set.add(s);
		} else {
			set.add(str);
		}
	}
	return hasNonNull ? Array.from(set).join(con) : null;
}

function jsonToArray(jsonStr) {
	if (jsonStr === null || typeof jsonStr !== 'string') return false;
	const args = JSON.parse(jsonStr);
	if (Array.isArray(args)) return args;
	return [jsonStr];
}

function nConcatJson(con, jsonStr) {
	const args = jsonToArray(jsonStr);
	if (args === false) return false;
	return nConcatCore(con, args);
}

function dConcatJson(con, jsonStr) {
	const args = jsonToArray(jsonStr);
	if (args === false) return false;
	return dConcatCore(con, args);
}

/*
function vagueMatches(pattern, values) {
	// pattern のバリデーション
	if (pattern === null || typeof pattern !== 'string') return false;
	const vaguePattern = strconv(pattern);

	// values のバリデーションと正規化
	if (values === null) return false;

	let valuesArray;
	if (typeof values === 'string') {
		try {
			// JSON 文字列としてパースを試みる
			valuesArray = JSON.parse(values);
		} catch (e) {
			// パース失敗時はスカラー文字列として配列化
			valuesArray = [values];
		}
	} else {
		valuesArray = values;
	}

	// 配列でない場合は false を返す
	if (!Array.isArray(valuesArray)) return false;

	// 各値に対して処理
	for (const value of valuesArray) {
		if (value === null || typeof value !== 'string') continue;
		const vagueValue = strconv(value);

		// %が含まれない（完全一致）
		if (!vaguePattern.includes('%')) {
			if (vagueValue === vaguePattern) return true;
		}
		// prefix%
		else if (vaguePattern.endsWith('%') && !vaguePattern.substring(0, vaguePattern.length - 1).includes('%')) {
			const prefix = vaguePattern.substring(0, vaguePattern.length - 1);
			if (vagueValue.startsWith(prefix)) return true;
		}
		// %suffix
		else if (vaguePattern.startsWith('%') && !vaguePattern.substring(1).includes('%')) {
			const suffix = vaguePattern.substring(1);
			if (vagueValue.endsWith(suffix)) return true;
		}
		// %middle% (最初の%と最後の%のみ)
		else if (vaguePattern.startsWith('%') && vaguePattern.endsWith('%') && vaguePattern.lastIndexOf('%') === vaguePattern.length - 1) {
			const middle = vaguePattern.substring(1, vaguePattern.length - 1);
			if (vagueValue.includes(middle)) return true;
		}
		// 複雑なパターンは非サポート（高速化のため）
	}

	return false;
}
*/

//SQLite ユーザ定義関数登録
function registerCustomFunctions() {
	if (!db) return;

	// 固定長 UDF（第3引数に引数個数を明示しても、省略して func.length に任せてもOK）
	db.create_function('IFNULLSTR', (x, y) => (x === null || x === '' ? y : x), 2);
	db.create_function('EXTNUM', (pattern, target) => extnum(pattern, target), 2);
	db.create_function('EXTNUM', (pattern, target, def) => extnum(pattern, target, def), 3);
	db.create_function('EXPLODE', (dlm, src, num) => src.split(preg_quote(dlm))[num], 3);
	db.create_function('STRCONV', (str) => strconv(str), 1);
	db.create_function('STRCONV', (str, opt) => strconv(str, opt), 2);
	db.create_function('REGEXP', (pattern, target) => _regexp(pattern, target), 2);
	db.create_function('REGEXP', (pattern, target, opt) => _regexp(pattern, target, opt), 3);
	db.create_function('RE_REPLACE', (pattern, target, replacement) => target.replace(new RegExp(pattern, 'g'), replacement), 3);

	// 可変長 UDF（SQLite 内部仕様と同じく minArgs = -nArg - 1 で指定！）
	// IF: 最小2引数以上 -> nArg = -3
	db.create_function('IF', (...args) => {
		for (let i = 0; i + 1 < args.length; i += 2) {
			const cond = args[i];
			if (cond !== null && cond !== 0 && Number(cond) !== 0) return args[i + 1];
		}
		return args.length % 2 === 1 ? args[args.length - 1] : null;
	}, -3);

	// MATCH: 2引数(左辺 MATCH 右辺)
	db.create_function('MATCH', (jsonOrPattern, value) => likeInJson(value, jsonOrPattern), 2);

	// LIKE_IN: 3引数以上(可変長スカラー: nArg = -4)
	db.create_function('LIKE_IN', (value, ...patterns) => likeInCore(value, patterns), -4);

	// N_CONCAT: 3引数以上(可変長スカラー: nArg = -4)
	db.create_function('N_CONCAT', (con, ...args) => nConcatCore(con, args), -4);

	// D_CONCAT: 3引数以上(可変長スカラー: nArg = -4)
	db.create_function('D_CONCAT', (con, ...args) => dConcatCore(con, args), -4);

	// ACFinder 互換 aggregate concat2 名称は gd_concat に変更
	db.create_aggregate('GD_CONCAT', {
		init: () => ({ con: undefined, res: '', first: true, hasNonNull: false }),
		step: (ctx, con, col) => {
			if (ctx.con === undefined) ctx.con = con;
			if (ctx.con === null) return ctx;
			if (col !== null) {
				ctx.hasNonNull = true;
				if (col !== '') {
					ctx.res += ctx.first ? col : ctx.con + col;
					ctx.first = false;
				}
			}
			return ctx;
		},
		finalize: ctx => {
			if (ctx.con === null || ctx.con === undefined || !ctx.hasNonNull) return null;
			return ctx.res;
		}
	});

	// ACFinder 互換 aggregate concat 名称は gn_concat に変更（Set による高速化版）
	db.create_aggregate('GN_CONCAT', {
		init: () => ({ con: undefined, set: new Set(), hasNonNull: false }),
		step: (ctx, con, col) => {
			if (ctx.con === undefined) ctx.con = con;
			if (ctx.con === null) return ctx;
			if (col !== null) {
				ctx.hasNonNull = true;
				if (col !== '') {
					const str = String(col);
					if (ctx.con !== '' && str.includes(ctx.con)) {
						for (const s of str.split(ctx.con)) ctx.set.add(s);
					} else {
						ctx.set.add(str);
					}
				}
			}
			return ctx;
		},
		finalize: ctx => {
			if (ctx.con === null || ctx.con === undefined || !ctx.hasNonNull) return null;
			return Array.from(ctx.set).join(ctx.con);
		}
	});

	// maxusage(baisu) 集約関数 2026.12.7 追加（2026.12.8 キャッシュ高速化版）
	// baisu を渡すと希釈倍数は最高濃度、使用量は最大量の baisu 原文を返す
	const amountPattern = /(\d[\d,]*(?:\.\d+)?)(?:\s*[～〜~]\s*(\d[\d,]*(?:\.\d+)?))?/;
	const parseAmount = value => {
		const match = value.match(amountPattern);
		return match ? Number((match[2] || match[1]).replace(/,/g, '')) : null;
	};
	const getUsageAmount = value => {
		const text = String(value);
		let withoutParentheses = text;
		let previous;
		do {
			previous = withoutParentheses;
			withoutParentheses = withoutParentheses.replace(/\([^()]*\)|（[^（）]*）/g, '');
		} while (withoutParentheses !== previous);

		const amount = parseAmount(withoutParentheses);
		if (amount !== null) return amount;

		const afterUsageUnit = text.match(/(?:当り|当たり|あたり)(.*)$/);
		if (afterUsageUnit) {
			const usageAmount = parseAmount(afterUsageUnit[1]);
			if (usageAmount !== null) return usageAmount;
		}

		const amounts = text.match(/\d[\d,]*(?:\.\d+)?(?:\s*[～〜~]\s*\d[\d,]*(?:\.\d+)?)?/g);
		return amounts ? parseAmount(amounts[amounts.length - 1]) : null;
	};

	const re_type = /倍(\(|$)/;
	const re_ratio = /.*?([\d\.]+)([～倍]).*/;

	// baisu パース結果のキャッシュ（tsusho ソート済み＆最大48パターン想定のため容量64で十分ヒット）
	const maxusageCache = new Map();
	const MAXUSAGE_CACHE_LIMIT = 64;
	let lastMaxusageKey = null;
	let lastMaxusageParsed = null;

	const parseBaisu = val => {
		if (val === lastMaxusageKey) return lastMaxusageParsed;

		let parsed = maxusageCache.get(val);
		if (!parsed) {
			const nVal = val === '原液' ? '1倍' : val;
			const isDilution = re_type.test(nVal);
			const num = isDilution
				? Number(nVal.replace(re_ratio, '$1'))
				: getUsageAmount(val);

			parsed = { raw: val, isDilution, nVal, num };

			if (maxusageCache.size >= MAXUSAGE_CACHE_LIMIT) {
				maxusageCache.delete(maxusageCache.keys().next().value);
			}
			maxusageCache.set(val, parsed);
		}

		lastMaxusageKey = val;
		lastMaxusageParsed = parsed;
		return parsed;
	};

	db.create_aggregate('MAXUSAGE', {
		step: (ctx, val) => {
			if (val === null || val === '') return ctx;
			const pVal = parseBaisu(val);
			if (!ctx) return pVal;

			if (pVal.isDilution) {
				return pVal.num < ctx.num ? pVal
					 : ctx.num < pVal.num ? ctx
					 : pVal.nVal < ctx.nVal ? pVal : ctx;
			} else {
				if (ctx.num === null || pVal.num === null) return pVal;
				return ctx.num > pVal.num ? ctx
					 : pVal.num > ctx.num ? pVal
					 : String(ctx.raw) > String(pVal.raw) ? pVal : ctx;
			}
		},
		finalize: ctx => (ctx ? ctx.raw : null)
	});

	// feedrice 除外式評価
	const jogaiCache = new Map();
	db.create_function('eval_jogai', (jogaisiki, tsusho, baisu, hoho) => {
		// 式が未設定（NULL または空文字）なら制限なし＝残す(1)
		if (!jogaisiki || jogaisiki.trim() === '') return 1;

		let fn = jogaiCache.get(jogaisiki);
		if (fn === undefined) {
			try {
				let expr = jogaisiki.trim();

				// 許可されたカラム名（tsusho, baisu, hoho）以外の識別子チェック（tusho等のタイポ検出）
				const withoutStrings = expr.replace(/'[^']*'/g, '');
				const tokens = withoutStrings.match(/\b[a-zA-Z_]\w*\b/g) || [];
				const allowed = new Set(['tsusho', 'baisu', 'hoho', 'in', 'like', 'and', 'or', 'not']);
				for (const token of tokens) {
					if (!allowed.has(token.toLowerCase())) {
						throw new Error(`許可されていない識別子 "${token}" が含まれています`);
					}
				}

				// SQL の IN (...) を JS 配列の includes に変換
				expr = expr.replace(/\b(tsusho|baisu|hoho)\s+in\s*\(([^)]+)\)/gi, '[$2].includes(ctx.$1)');

				// SQL の LIKE '...' を正規表現テストに変換
				expr = expr.replace(/\b(tsusho|baisu|hoho)\s+like\s+'([^']*)'/gi, (_, col, pattern) => {
					const regexStr = '^' + pattern
						.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
						.replace(/%/g, '.*')
						.replace(/_/g, '.') + '$';
					return `/${regexStr}/.test(ctx.${col} || '')`;
				});

				// 残りのカラム参照を ctx.xxx に置換（=, != 等の直接比較用）
				expr = expr.replace(/(?<!ctx\.)\b(tsusho|baisu|hoho)\b/gi, (m) => `ctx.${m.toLowerCase()}`);

				// SQL 演算子を JS 演算子に変換
				expr = expr
					.replace(/\s*<>\s*/g, ' !== ')
					.replace(/\s*!=\s*/g, ' !== ')
					.replace(/(?<![<>!])=(?!=)/g, ' === ')
					.replace(/\band\b/gi, '&&')
					.replace(/\bor\b/gi, '||')
					.replace(/\bnot\b/gi, '!');

				fn = new Function('ctx', `return Boolean(${expr});`);
			} catch (e) {
				console.warn(`[feedrice.jogaisiki 構文エラー] テーブルを修正してください: "${jogaisiki}"\n理由: ${e.message}`);
				fn = null; // エラー時はキャッシュして再警告を防ぐ（安全側で残す場合は () => true）
			}
			jogaiCache.set(jogaisiki, fn);
		}

		if (!fn) return 1; // 構文エラー時は警告を出した上で除外しない（必要に応じて 0 に変更）
		return fn({ tsusho, baisu, hoho }) ? 1 : 0;
	});

	console.log("User defined functions registered.");
}

//ローディング表示
async function waiting(sw = true, msg = '', msg2 = '') {
	const obj = document.getElementById('loading');
	if (!obj) return;

	// #loading要素の中身が空の場合、ローダー要素を生成する
	if (obj.children.length === 0) {
		const loader = document.createElement('div');
		loader.classList.add('loader');
		obj.appendChild(loader);
		const msgP = document.createElement('p');
		obj.appendChild(msgP);
		const waitP = document.createElement('p');
		waitP.innerHTML = 'しばらくお待ちください。';
		obj.appendChild(waitP);
	}

	if (sw) {
		if (!msg) msg = 'データベースダウンロード中';
		obj.getElementsByTagName('p')[0].innerHTML = msg;
		if (msg2) obj.getElementsByTagName('p')[1].innerHTML = msg2;
		obj.style.display = 'block';
		// メッセージ変更を確実にブラウザへ描画させるための yield
		await new Promise(resolve => setTimeout(resolve, 50));
	} else {
		obj.style.display = 'none';
	}
}

//DBオブジェクト初期化
function initDB() {
	registerCustomFunctions(); // ユーザ定義関数を登録
	//db.run('pragma temp_store = 2;'); // テンポラリファイルをメモリに作成
	console.log("Database initialized.");
	lastUpdate = db.exec("select * from info where item = 'LastUpdate'")[0].values[0][1];
	currentDbUpdate = lastUpdate;

	const dbUpdateElement = document.querySelector('#db-update');

	if (dbUpdateElement) {
		// 過去データ参照モード（historical-modeクラスがある場合）は、ここでは上書きしない
		if (!dbUpdateElement.classList.contains('historical-mode')) {
			dbUpdateElement.innerHTML = (dbStatusCached ? '保存DB:' : '最新DB:') + lastUpdate;
			if (dbStatusCached) dbUpdateElement.className = 'cached-mode';
		}
		// 最新 DB の場合はクリックイベントを追加、保存 DB の場合はオフラインなので DB 変更不可
		if (!dbStatusCached) {
			dbUpdateElement.removeEventListener('click', showReleaseDialog); //重複登録防止のため一旦削除
			dbUpdateElement.addEventListener('click', showReleaseDialog);
		}
	}
}

//unzip
async function unzip(abuf, name) {
	const dbname = name.split('.').shift() + '.db';
	const zip = await new JSZip().loadAsync(abuf);
	const res = await zip.files[dbname].async('uint8array');
	return res;
}

// SQL を url から読んで実行（何も返さない）
async function execSQLLoadFromURL(url) {
	try {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`レスポンスステータス: ${response.status}`);
		db.run(convTemplate(await response.text()));
		if (debug) console.log('Executed: ' + url);
	} catch (error) {
		console.error(error.message);
	}
}

function convTemplate(sql) {
	// 先頭の/* @template: {...} or [...] */コメントを抽出
	const commentRegex = /^\/\*\s*@template: (\{[\s\S]*?\}|\[\s*\{[\s\S]*?\}\s*\])\s*\*\//m;
	const match = sql.match(commentRegex);
	
	if (!match) {
		return sql; // テンプレートがない場合はそのまま返す
	}

	// JSONパース
	let configs;
	try {
		configs = JSON.parse(match[1]);
		// 単一オブジェクトの場合は配列に変換
		configs = Array.isArray(configs) ? configs : [configs];
	} catch (e) {
		throw new Error('Invalid JSON in template instruction: ' + e.message);
	}

	// SQLを一行ずつ分割
	const lines = sql.split('\n');
	let output = [];
	let inTargetView = false;
	let currentViewName = '';
	let currentPatternRegex = null;
	let currentTemplate = '';

	// ビュー定義の開始を検出
	const viewStartRegex = /^\s*(?:CREATE\s+(?:TEMP\s+)?VIEW\s+(\w+)\s+AS\s*)/i;

	for (let line of lines) {
		// ビュー定義の開始をチェック
		const viewMatch = line.match(viewStartRegex);
		if (viewMatch) {
			currentViewName = viewMatch[1];
			inTargetView = false;
			currentPatternRegex = null;
			currentTemplate = '';

			// 現在のビューに対応するテンプレートを探す
			for (const config of configs) {
				if (config.views.includes(currentViewName)) {
					inTargetView = true;
					currentPatternRegex = new RegExp(config.pattern, 'g');
					currentTemplate = config.template;
					break;
				}
			}
		}

		// 対象ビュー内でパターンマッチングと置換
		if (inTargetView && currentPatternRegex) {
			line = line.replace(currentPatternRegex, (match, group1) => {
				return currentTemplate.replace(/\$1/g, group1);
			});
		}

		// ビュー定義の終了をチェック
		if (line.trim().endsWith(';')) {
			inTargetView = false;
			currentViewName = '';
			currentPatternRegex = null;
			currentTemplate = '';
		}

		output.push(line);
	}

	return output.join('\n');
}

// タブ専用 view 等の設定
async function setTabViews() {
	if (!db) {
		console.log('setTabViews: Database is not loaded.');
		return;
	}
	const viewScriptElement = document.getElementById('views_or_tables');
	if (!viewScriptElement) {
		console.log('setTabViews: Element with id "views_or_tables" not found.');
		return;
	}

	let sqlContent = '';
	// src属性がある場合はfetchで外部ファイルを取得、なければtextContentから取得
	if (viewScriptElement.src) {
		try {
			const response = await fetch(viewScriptElement.src);
			if (!response.ok) throw new Error(`Failed to fetch view SQL from ${viewScriptElement.src}: ${response.statusText}`);
			sqlContent = await response.text();
		} catch (error) {
			console.error(error);
			return;
		}
	} else {
		sqlContent = viewScriptElement.textContent;
	}

	let sql = convTemplate(sqlContent);
	if (sql) db.run(sql);
}

// ファイルのベース名取得
function basename(filename) {
	const parts = filename.split('/').pop().split('.');
	// 最後の要素（拡張子）を除いた部分を結合して返す
	return parts.length > 1 ? parts.slice(0, -1).join('.') : parts[0];
}

function extendSqlJs(SQL) {
	const DBProto = SQL.Database.prototype;
	if (DBProto._extended) return;
	DBProto._extended = true;

	// 1. サブ DB を ArrayBuffer / Uint8Array から ATTACH するメソッド（sql.js 1.17.0 対応版）
	DBProto.attachArrayBuffer = function (data, dbname = 'sub') {
		if (!data) return this;
		const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
		const escapedSchema = dbname.replace(/"/g, '""');

		const tmpDb = new SQL.Database(bytes);
		try {
			const dbList = tmpDb.exec('PRAGMA database_list;');
			const vfsPath = dbList[0].values[0][2];
			this.run(`ATTACH DATABASE '${vfsPath.replace(/'/g, "''")}' AS "${escapedSchema}";`);
		} finally {
			tmpDb.close();
		}

		return this;
	};

	// C API バインディング（初回のみ遅延初期化）
	let capi = null;
	function getCapi() {
		if (capi) return capi;
		capi = {
			create_function_v2: SQL.cwrap('sqlite3_create_function_v2', 'number',
				['number', 'string', 'number', 'number', 'number', 'number', 'number', 'number', 'number']),
			value_type: SQL.cwrap('sqlite3_value_type', 'number', ['number']),
			value_double: SQL.cwrap('sqlite3_value_double', 'number', ['number']),
			value_text: SQL.cwrap('sqlite3_value_text', 'string', ['number']),
			value_bytes: SQL.cwrap('sqlite3_value_bytes', 'number', ['number']),
			value_blob: SQL.cwrap('sqlite3_value_blob', 'number', ['number']),
			result_null: SQL.cwrap('sqlite3_result_null', null, ['number']),
			result_int: SQL.cwrap('sqlite3_result_int', null, ['number', 'number']),
			result_double: SQL.cwrap('sqlite3_result_double', null, ['number', 'number']),
			result_text: SQL.cwrap('sqlite3_result_text', null, ['number', 'string', 'number', 'number']),
			result_blob: SQL.cwrap('sqlite3_result_blob', null, ['number', 'number', 'number', 'number']),
			result_error: SQL.cwrap('sqlite3_result_error', null, ['number', 'string', 'number'])
		};
		return capi;
	}

	const origCreateFunction = DBProto.create_function;

	// 2. C API 直叩き対応版 create_function(name, func, nArg)
	// - nArg 未指定 または nArg >= 0: sql.js 標準登録
	// - nArg < 0: C API 経由で真の可変長 UDF（narg = -1）として登録し、0 .. minArgs-1 にはエラー関数を自動登録
	DBProto.create_function = function (name, func, nArg) {
		if (!this._variadicUdfs) this._variadicUdfs = new Map();
		const lowerName = name.toLowerCase();

		if (nArg === undefined || nArg >= 0) {
			// 本物の固定長 UDF が登録されたら、同じ引数数のダミー記録を解除
			const actualArgs = nArg !== undefined ? nArg : func.length;
			this._variadicUdfs.get(lowerName)?.dummies.delete(actualArgs);
			return origCreateFunction.call(this, name, func);
		}

		const api = getCapi();
		const minArgs = -nArg - 1;
		const SQLITE_UTF8 = 1;
		const SQLITE_DETERMINISTIC = 0x800;
		const SQLITE_TRANSIENT = -1;

		// 0 .. minArgs - 1 個の引数で呼ばれた際にエラーを投げるダミー関数を自動登録
		// （※別途 2引数版などを明示登録した場合はそちらが上書きされる）
		const entry = this._variadicUdfs.get(lowerName) || { minArgs, dummies: new Set() };
		entry.minArgs = minArgs;
		for (let i = 0; i < minArgs; i++) {
			entry.dummies.add(i);
			const argNames = Array.from({ length: i }, (_, idx) => `a${idx + 1}`);
			const errFunc = new Function(
				...argNames,
				`throw new Error('wrong number of arguments to function ${name.replace(/'/g, "\\'")}()');`
			);
			origCreateFunction.call(this, name, errFunc);
		}
		this._variadicUdfs.set(lowerName, entry);

		// xFunc(sqlite3_context *pCtx, int argc, sqlite3_value **argv)
		const xFuncPtr = SQL.addFunction((pCtx, argc, argv) => {
			if (argc < minArgs) {
				api.result_error(pCtx, `wrong number of arguments to function ${name}()`, -1);
				return;
			}
			try {
				const args = new Array(argc);
				const buf = capturedWasmMemory.buffer;
				const heap32 = new Int32Array(buf);
				const baseIdx = argv >> 2;

				for (let i = 0; i < argc; i++) {
					const pVal = heap32[baseIdx + i];
					const type = api.value_type(pVal);
					if (type === 5) { // SQLITE_NULL
						args[i] = null;
					} else if (type === 1 || type === 2) { // SQLITE_INTEGER / SQLITE_FLOAT
						args[i] = api.value_double(pVal);
					} else if (type === 3) { // SQLITE_TEXT
						args[i] = api.value_text(pVal);
					} else { // SQLITE_BLOB (4)
						const len = api.value_bytes(pVal);
						const ptr = api.value_blob(pVal);
						args[i] = len > 0 ? new Uint8Array(buf, ptr, len).slice() : new Uint8Array(0);
					}
				}

				const res = func(...args);

				// JS の返り値の型に応じて SQLite へ自動返却
				if (res === null || res === undefined) {
					api.result_null(pCtx);
				} else if (typeof res === 'number') {
					Number.isInteger(res) ? api.result_int(pCtx, res) : api.result_double(pCtx, res);
				} else if (typeof res === 'boolean') {
					api.result_int(pCtx, res ? 1 : 0);
				} else if (res instanceof Uint8Array) {
					const ptr = SQL._malloc(res.byteLength);
					new Uint8Array(capturedWasmMemory.buffer, ptr, res.byteLength).set(res);
					api.result_blob(pCtx, ptr, res.byteLength, SQLITE_TRANSIENT);
					SQL._free(ptr);
				} else {
					api.result_text(pCtx, String(res), -1, SQLITE_TRANSIENT);
				}
			} catch (err) {
				api.result_error(pCtx, String(err && err.message ? err.message : err), -1);
			}
		}, 'viii');

		// DB close 時に関数ポインタを解放できるよう記録
		if (!this._udfPointers) this._udfPointers = [];
		this._udfPointers.push(xFuncPtr);

		// nArg = -1（真の可変長）として登録
		const rc = api.create_function_v2(
			this.db, name, -1, SQLITE_UTF8 | SQLITE_DETERMINISTIC, 0, xFuncPtr, 0, 0, 0
		);
		if (rc !== 0) {
			SQL.removeFunction(xFuncPtr);
			throw new Error(`sqlite3_create_function_v2(${name}) failed: ${rc}`);
		}
		return this;
	};

	// DB クローズ時に登録した関数ポインタをクリーンアップ
	const origClose = DBProto.close;
	DBProto.close = function () {
		if (this._udfPointers) {
			this._udfPointers.forEach(ptr => {
				try { SQL.removeFunction(ptr); } catch (_) {}
			});
			this._udfPointers = [];
		}
		return origClose.apply(this, arguments);
	};
}

// sql.js 初期化共通ヘルパー（<script>タグの src から wasm のパスを自動解決）
async function getSqliteInstance() {
	if (typeof WebAssembly === 'undefined' || typeof WebAssembly.instantiate !== 'function') {
		throw new Error('お使いのブラウザは WebAssembly に対応していないため、この機能を利用できません。最新のブラウザをご利用ください。');
	}

	const sqlJsScript = Array.from(document.scripts).find(
		s => s.src && (s.src.includes('sql-wasm') || s.src.includes('sql.js'))
	);
	if (!sqlJsScript) {
		throw new Error('sql.js のスクリプトタグが見つかりませんでした。');
	}
	const sqlJsPath = sqlJsScript.src.substring(0, sqlJsScript.src.lastIndexOf('/') + 1);
	if (debug) console.log('[sql.js Path]', sqlJsPath);

	const SQL = await initSqlJs({
		locateFile: (file) => `${sqlJsPath}${file}`
	});

	// 初期化直後にメモリ捕捉と C API バインディングの利用可否を検証
	if (!capturedWasmMemory || typeof SQL.addFunction !== 'function') {
		throw new Error('データベースエンジンのメモリ空間にアクセスできませんでした。最新の Chrome / Edge / Safari / Firefox などの標準ブラウザをご利用ください。');
	}

	extendSqlJs(SQL);
	return SQL;
}

// DB ロード(新版): サーバ DB ファイルと IndexedDB 保存ファイルのタイムスタンプを比較して、サーバが新しければサーバからフェッチ、それ以外なら IndexedDB からロード
async function fetchDB(optiondb = '') {
	//if (local || db !== null) return Promise.resolve();
	if (local || db !== null) return;

	const fcDB = await openDB('fileCacheDB');
	
	let files = [
		{ fileName: `${maindb}.zip`, serverUrl: `${datdir}${maindb}.zip` },
		{ fileName: `${subdb}.zip`, serverUrl: `${datdir}${subdb}.zip` }
		//,{ fileName: 'option.db', serverUrl: 'option.db' } //ここに ATTACH するサブデータベースファイルを複数追加可能
	];

	// optiondb がある場合、files の init_creqte_view.sql の前に追加
	if (optiondb) files.push({ fileName: optiondb.split('/').pop(), serverUrl: optiondb });

	await waiting(true);
	let errorOccurred = false;
	try {
		console.log('Starting fetchOrLoadFile for all files...');
		const results = await Promise.all(
			files.map(file => fetchOrLoadFile(fcDB, file.fileName, file.serverUrl, false))
		);
		const blobs = results.map(r => r.blob);
		dbStatusCached = results[0].isFallback;
		console.log('All files fetched/loaded.');

		console.log('Initializing SQLite...');
		await waiting(true, 'SQLエンジン初期化中...');
		const SQL = await getSqliteInstance();
		
		//メイン DB ロード
		console.log('Loading main DB...');
		await waiting(true, 'メインデータベース読込中...');
		var dbname = basename(files[0].fileName) + '.db';
		db = new SQL.Database(await unzip(new Uint8Array(await blobs[0].arrayBuffer()), dbname));
		initDB();
		console.log(`Main database loaded from ${dbname}.`);
		
		//サブ DB ロード & attach
		for(let j = 1; j < files.length; j++) {
			console.log(`Attaching sub DB ${files[j].fileName}...`);
			await waiting(true, `サブデータベース読込中: ${files[j].fileName}`);
			dbname = basename(files[j].fileName) + '.db';
			let content = new Uint8Array(await blobs[j].arrayBuffer());
			if (files[j].fileName.split('.').pop() == 'zip') content = await unzip(content, dbname);
			db.attachArrayBuffer(content, basename(files[j].fileName));
			console.log(`Sub database attached from ${dbname}.`);
		}
		
		// init_create_view 実行
		await waiting(true, 'データ構築中...');
		await execSQLLoadFromURL('./init_create_view.sql');
		await setTabViews();

		// キャッシュ利用が発生したファイルがあればバナーで案内（alert は廃止）
		const bgFiles = results.filter(r => r.isBackground);
		const offlineFallbackFiles = results.filter(r => r.isFallback && !r.isBackground).map(r => r.fileName);

		if (bgFiles.length > 0) {
			showBgDownloadingBanner();
		} else if (offlineFallbackFiles.length > 0) {
			showOfflineFallbackBanner(offlineFallbackFiles);
		}

		console.log('fetchDB completed.');
	} catch (error) {
		console.error('Error in fetchDB:', error);
		await waiting(true, 'エラーが発生しました。<br>' + error.message, '回線状況の良い時に、再アクセスしてください');
		errorOccurred = true;
	} finally {
		fcDB.close();
		if (!errorOccurred) await waiting(false);
		//return Promise.resolve();
	}
}

// リポジトリの releases.json から履歴一覧を取得してダイアログ表示
async function showReleaseDialog() {
	const dialogId = 'release-menu';
	let dialog = document.getElementById(dialogId);
	
	if (!dialog) {
		dialog = document.createElement('dialog');
		dialog.id = dialogId;
		dialog.className = 'menu-dialog';
		dialog.style.outline = 'none';
		document.body.appendChild(dialog);
	}

	dialog.innerHTML = '<div class="menu-container"><p>バージョン一覧を取得中...</p></div>';
	dialog.showModal();

	try {
		const response = await fetch(`${datdir}releases.json`, { cache: 'no-cache' });
		if (!response.ok) throw new Error('バージョン一覧の取得に失敗しました。');
		const releases = await response.json();

		// tag の降順にソート
		releases.sort((a, b) => b.tag.localeCompare(a.tag));

		dialog.innerHTML = `
			<div class="menu-container">
				<div class="menu-item menu-item-latest">
					<div class="menu-item-name">🔄 最新版に戻す (キャッシュから復元)</div>
				</div>
				<ul class="menu-list">
					${releases.slice(1).map(rel => `
						<li class="menu-item"
							data-tag="${rel.tag}"
							data-release-name="${rel.name}"
							>
							<div class="menu-item-name">${rel.name}</div>
						</li>
					`).join('')}
				</ul>
			</div>
			<form method="dialog"><span>過去のデータベースを選択</span><button style="outline:none;">閉じる</button>
			</form>
		`;

		dialog.querySelector('.menu-item-latest').addEventListener('click', async () => {
			dialog.close();
			await loadLatestFromCache();
		});

		dialog.querySelectorAll('.menu-item[data-tag]').forEach(item => {
			item.addEventListener('click', async () => {
				const tag = item.dataset.tag;
				const releaseName = item.dataset.releaseName;
				dialog.close();
				await loadHistoricalDB(tag, releaseName);
			});
		});
	} catch (error) {
		dialog.innerHTML = `<div class="menu-container"><p class="error">エラー: ${error.message}<br><small>ローカルファイル(file://)として実行している場合は、外部への接続がブラウザに制限されます。</small></p></div><form method="dialog"><button>閉じる</button></form>`;
	}

	dialog.addEventListener('click', (event) => {
		if (event.target === dialog) {
			dialog.close();
		}
	});
}

// キャッシュ(IndexedDB)からファイルを取得する内部ヘルパー
async function getFileFromCache(fcDB, fileName) {
	const localFile = await getLocalFile(fcDB, fileName);
	if (!localFile || !localFile.blob) throw new Error(`${fileName} がキャッシュに見つかりません。`);
	
	let storedData = localFile.blob;
	// Base64デコード処理（fetchOrLoadFileのロジックを流用）
	if (typeof storedData === 'string' && storedData.startsWith('data:')) {
		const parts = storedData.split(',');
		const mime = parts[0].match(/:(.*?);/)[1];
		const base64 = parts[1];
		const binary = atob(base64);
		const uint8Array = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			uint8Array[i] = binary.charCodeAt(i);
		}
		storedData = new Blob([uint8Array], { type: mime });
	}
	return storedData;
}

// 過去のデータベースをロード
async function loadHistoricalDB(tag, releaseName) {
	
	await waiting(true, `${releaseName} を取得中...`);
	const fcDB = await openDB('fileCacheDB');

	try {
		// 1. 指定された過去の acis.zip を github raw ドメインから取得
		const githubRawDataUrl = `https://raw.githubusercontent.com/macs-labo/macs/${tag}/data/acis.zip`;
		const { blob: acisBlob, lastModified } = await fetchFile(githubRawDataUrl);
		
		// 2. 必要な他のファイル（spec, sql）は既存の IndexedDB から取得
		const specBlob = await getFileFromCache(fcDB, `${subdb}.zip`);
		//const sqlBlob = await getFileFromCache(fcDB, 'init_create_view.sql');

		// 3. 現在のDBを閉じる
		if (db) db.close();

		// 4. SQL.js 再構築
		//const sqlJsScript = Array.from(document.scripts).find(s => s.src && (s.src.includes('sql-wasm') || s.src.includes('sql.js')));
		//const sqlJsPath = sqlJsScript.src.substring(0, sqlJsScript.src.lastIndexOf('/') + 1);
		//const SQL = await initSqlJs({ locateFile: filename => `${sqlJsPath}${filename}` });
		// 4. SQLite 再構築
		const SQL = await getSqliteInstance();

		await waiting(true, '過去データを展開中...');
		db = new SQL.Database(await unzip(new Uint8Array(await acisBlob.arrayBuffer()), 'acis.db'));

		const dbUpdateElement = document.querySelector('#db-update');
		if (dbUpdateElement) {
			dbUpdateElement.classList.add('historical-mode');
			currentDbUpdate = releaseName.replace('Release ', '').replace(/分$/, '')
			dbUpdateElement.innerHTML = `⚠️過去参照: ${currentDbUpdate}`;
		}

		initDB();
		// サブDBアタッチ & ビュー作成
		const specContent = await unzip(new Uint8Array(await specBlob.arrayBuffer()), 'spec.db');
		db.attachArrayBuffer(specContent, 'spec');
		await execSQLLoadFromURL('./init_create_view.sql');
		await setTabViews();

	} catch (error) {
		console.error('Error loading historical DB:', error);
		alert('データベースの切り替えに失敗しました。\n' + error.message);
	} finally {
		fcDB.close();
		await waiting(false);
	}
}

// キャッシュされている最新のデータベースをロードして復元
async function loadLatestFromCache() {
	await waiting(true, '最新データを復元中...');
	const fcDB = await openDB('fileCacheDB');
	
	try {
		// IndexedDBから全ファイルを取得
		const acisBlob = await getFileFromCache(fcDB, `${maindb}.zip`);
		const specBlob = await getFileFromCache(fcDB, `${subdb}.zip`);

		if (db) db.close();

		const SQL = await getSqliteInstance();

		// メイン DB
		db = new SQL.Database(await unzip(new Uint8Array(await acisBlob.arrayBuffer()), 'acis.db'));

		// 過去データ表示モードを解除
		const dbUpdateElement = document.querySelector('#db-update');
		if (dbUpdateElement) {
			dbUpdateElement.classList.remove('historical-mode');
		}
		currentDbUpdate = lastUpdate;

		initDB();

		// サブ DB アタッチ
		const specContent = await unzip(new Uint8Array(await specBlob.arrayBuffer()), 'spec.db');
		db.attachArrayBuffer(specContent, 'spec');

		// ビュー再構築
		//const transformedSql = convTemplate(await sqlBlob.text());
		//await db.run(transformedSql);
		await execSQLLoadFromURL('./init_create_view.sql');
		await setTabViews();

	} catch (error) {
		console.error('Error restoring latest DB:', error);
		alert('データの復元に失敗しました。ページをリロードしてください。\n' + error.message);
	} finally {
		fcDB.close();
		await waiting(false);
	}
}

function getCurrentTheme() {
	const osColorScheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	return localStorage.getItem('theme') || osColorScheme;
}

function openCautionDialog() {
	if (document.querySelector('#resultPane .caution-dialog')) return;
	const resultPane = document.getElementById('resultPane');
	if (!resultPane || cautionDate <= Number(localStorage.getItem('caution'))) return;
	const cautionDiv = document.createElement('div');
	cautionDiv.className = 'caution-dialog';
	cautionDiv.innerHTML = `
		<h3 class="caution-title">使用上の注意事項</h3>
		<ul>
			<li>当サイト(携帯農薬検索実験室)が本サービスで提供する情報は、FAMIC(独立行政法人農林水産消費安全技術センター)ホームページから取得した農薬登録情報を当サイトで加工し、検索できるようにしたものです。</li>
			<li>情報取得先であるFAMICは、FAMICホームページの情報を用いて当サイトが行う本サービスの提供等の一切の行為により、直接または間接的に生じた利用者またはそれ以外の第三者の損害については、その内容、方法の如何にかかわらず、一切責任を負いません。</li>
			<li>当サイト運営者は、FAMICホームページから取得した農薬登録情報の加工及び検索に万全を期していますが、本サービスを利用した結果いかなる損害が発生したとしても、一切責任を負いません。</li>
			<li>本サービスが使用するデータベースおよびプログラムのソースコードは MIT ライセンスで公開していますが、サービスの持続性確保のため、必ず「<a href="https://github.com/macs-labo/macs#readme" target="_blank">利用規約</a>」をご確認の上、不具合報告等のメインテナンスへの協力をお願いします。</li>
			</ul>
		<div>
			<button id="accept-caution" disabled>承諾</button>
			<span><a href="https://github.com/macs-labo/macs#readme" target="_blank">利用規約</a>へのリンクをクリックすると、「承諾」ボタンが有効化されます。本注意事項を表示したままでも利用可能ですが、「承諾」いただくと以後非表示になります。</span>
		</div>
	`;
	resultPane.appendChild(cautionDiv);

	const readmeLinks = cautionDiv.querySelectorAll('a');
	const acceptBtn = cautionDiv.querySelector('#accept-caution');
	readmeLinks.forEach(readmeLink => {
		readmeLink.addEventListener('click', () => {
			acceptBtn.disabled = false;
		});
	});

	acceptBtn.addEventListener('click', function() {
		localStorage.setItem('caution', Date.now());
		cautionDiv.remove();
		const cautionLink = document.querySelector('#caution a');
		if (cautionLink) cautionLink.className = 'accepted';
	});
}

// 通知受信設定ダイアログの表示
function showNotificationDialog() {
	const dialogId = 'notification-dialog';
	let dialog = document.getElementById(dialogId);
	if (!dialog) {
		dialog = document.createElement('dialog');
		dialog.id = dialogId;
		dialog.className = 'menu-dialog';
		document.body.appendChild(dialog);
	}

	// デスクトップ版（タイトルバーのベルアイコン）からの呼び出し時の位置調整
	const noticeBell = document.querySelector('#title-bar .notice-bell');
	let iconUse = null;
	if (noticeBell) {
		const rect = noticeBell.getBoundingClientRect();
		dialog.style.position = 'fixed';
		dialog.style.margin = '0';
		dialog.style.top = (rect.bottom + 5) + 'px';
		dialog.style.right = '10px';
		dialog.style.left = 'auto';
		iconUse = noticeBell.querySelector('svg use');
	} else {
		// モバイル版などはスタイルをリセットして中央表示
		dialog.style.cssText = '';
	}

	const render = async () => {
		const isRegistered = localStorage.getItem('notice') === 'true';
		const statusText = isRegistered ? '通知：有効' : '通知：無効';
		const btnText = isRegistered ? '受信を解除する' : '受信を登録する';
		const iconId = isRegistered ? 'bell-off' : 'bell';

		dialog.innerHTML = `
			<div class="menu-container">
				<div class="info-container">
					<svg class="icon" style="width: 32px; height: 32px; color: var(--text-color-dark);;">
						<use href="icons.svg#${iconId}"></use>
					</svg>
					<h2>${statusText}</h2>
					<p>農薬DB及びアプリが更新された際、<br>お使いのデバイスに通知を送信し、<br>自動更新可能にします。</p>
					<button type="button" id="notice-toggle-btn">${btnText}</button>
				</div>
			</div>
			<form method="dialog">
				<span>DB/アプリ更新通知</span><button>閉じる</button>
			</form>
		`;

		dialog.querySelector('#notice-toggle-btn').onclick = async () => {
			try {
				waiting(true, '設定を更新中...');
				const registration = await navigator.serviceWorker.ready;
				const API_BASE = window.location.hostname === 'macs.vercel.app' ? '' : 'https://macs.vercel.app';
				const API_URL = `${API_BASE}/api/subscribe`;

				if (isRegistered) {
					// 購読解除処理
					const subscription = await registration.pushManager.getSubscription();
					if (subscription) {
						await fetch(API_URL, {
							method: 'DELETE',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({ endpoint: subscription.endpoint })
						});
						await subscription.unsubscribe();
					}
					localStorage.removeItem('notice');
					if (iconUse) iconUse.href.baseVal = 'icons.svg#bell';
				} else {
					// 新規購読処理
					const subscription = await registration.pushManager.subscribe({
						userVisibleOnly: true,
						applicationServerKey: 'BLqC0pbi0_CYdc8u2P41KVaVIW4v5ldF5OH_p6zf9646fiUGURpsBZmeIAHBSHhU-XUDM78IQfNGNcUYGy5SQU4'
					});
					await fetch(API_URL, {
						method: 'POST',
						body: JSON.stringify(subscription),
						headers: { 'Content-Type': 'application/json' }
					});
					localStorage.setItem('notice', 'true');
					if (iconUse) iconUse.href.baseVal = 'icons.svg#bell-off';
				}
				await render(); // 表示を最新の状態に更新
			} catch (err) {
				console.error(err);
				alert('通知設定の変更に失敗しました。ブラウザの設定で通知が許可されているか確認してください。');
			} finally {
				waiting(false);
			}
		};
	};

	render();
	dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
	dialog.showModal();
}

// テーマ適用（カスタムCSS含む）
// カスタムCSS適用（CSS優先度確保のため DOMContentLoaded で実行）
window.addEventListener('DOMContentLoaded', () => {
	const activeCss = localStorage.getItem('active_theme_css');
	if (activeCss) {
		let style = document.getElementById('user-custom-css-tag');
		if (!style) {
			style = document.createElement('style');
			style.id = 'user-custom-css-tag';
			document.head.appendChild(style);
		}
		style.textContent = activeCss;
	}
});

// 他のタブでのテーマ変更を検知して反映
window.addEventListener('storage', (event) => {
	if (event.key === 'theme') {
		const theme = event.newValue;
		document.documentElement.setAttribute('data-theme', theme);
		if (typeof editor !== 'undefined' && editor) {
			editor.setOption('theme', theme === 'dark' ? 'darcula' : 'eclipse');
		}
		if (typeof tables !== 'undefined' && tables) {
			const htTheme = 'ht-theme-classic' + (theme === 'dark' ? '-dark' : '');
			const tableList = Array.isArray(tables) ? tables : [tables];
			tableList.forEach(table => {
				if (table && typeof table.updateSettings === 'function') {
					table.updateSettings({ themeName: htTheme });
					table.render();
				}
			});
		}
	} else if (event.key === 'active_theme_css') {
		let style = document.getElementById('user-custom-css-tag');
		if (!style) {
			style = document.createElement('style');
			style.id = 'user-custom-css-tag';
			document.head.appendChild(style);
		}
		style.textContent = event.newValue;
	} else if (event.key === 'caution') {
		// 他のタブで「承諾」された場合、ダイアログを消して表示を更新する
		const cautionDiv = document.querySelector('#resultPane .caution-dialog');
		if (cautionDiv) cautionDiv.remove();
		
		const cautionLink = document.querySelector('#caution a');
		if (cautionLink) cautionLink.className = 'accepted';
	}
});

// タブの実行状況
let tabExecuted = false;

// 新しい関数: ローカルファイル選択時の処理
async function handleLocalFileSelection(file) {
	if (!file) return;

	await waiting(true, 'ファイルを読み込んでいます...');
	try {
		const templateHtml = await file.text();
		// proc.html を現在のタブで開く（既に proc.html の場合はリロードされる）
		sessionStorage.setItem('procTemplateHtml', templateHtml);
		sessionStorage.setItem('procTemplateFileName', file.name);
		window.open('proc.html', '_self');
	} catch (e) {
		console.error('ファイルの読み込み中にエラーが発生しました:', e);
		alert('ファイルの読み込みに失敗しました。');
	} finally {
		await waiting(false);
	}
}

// DOM読込完了時の初期設定
window.addEventListener('DOMContentLoaded', function() {

	// #title-bar がない場合は、タイトルバー関連 UI の初期化をスキップ
	const titleBar = document.getElementById('title-bar');
	if (titleBar) {
		// ドキュメントタイトル設定
		const fileName = window.location.pathname.split('/').pop();
		const currentTab = tabs.find(tab => tab.file === fileName);
		if (currentTab) {
			document.title = `${currentTab.name}/ACFinder`;
		}

		// タイトルバー設定
		//const titleBar = document.getElementById('title-bar');
		const tabHeader = document.createElement('div');
		tabHeader.className = 'tab_header';
		titleBar.appendChild(tabHeader);
		const titleWrapper= document.createElement('div');
		const title = document.createElement('h1');
		title.textContent = 'ACFinderBE DT' + (debug ? ' 開発版' : '');
		titleWrapper.appendChild(title);
		const version = document.createElement('span');
		const baseUrl = `${github}/${ debug ? 'dev' : 'main'}/archives`;
		version.innerHTML = `Release <a href="${baseUrl}/acfinder${appVer}.zip">${appVer}</a>`;
		titleWrapper.appendChild(version);
		titleBar.appendChild(titleWrapper);
		const subtitle = document.createElement('h2');
		let year = appVer.split('.')[0];
		if (year !== '2025') year = '2025-' + year;
		subtitle.innerHTML = `Agricultural Chemicals Finder Browser Edition for Desktop<br/>&copy; ${year} TEAM ACFinder / Licensed under the MIT Lic.`;
		titleBar.appendChild(subtitle);
		const dataWrapper= document.createElement('div');
		const dbUpdate =  document.createElement('p');
		dbUpdate.id = 'db-update';
		dataWrapper.appendChild(dbUpdate);
		titleBar.appendChild(dataWrapper);
 		const caution = document.createElement('span');
		caution.id = 'caution';
		caution.innerHTML = '<a href="#" class="unaccepted">使用上の注意事項</a>';
		dataWrapper.appendChild(caution);
		setCautionClass();
		const noticeRegistered = localStorage.getItem('notice') || false;
		const notice = document.createElement('div');
		notice.className = 'notice-bell';
		const noticeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
		noticeIcon.classList.add('icon');
		const iconHint = document.createElementNS('http://www.w3.org/2000/svg', 'title');
		iconHint.textContent = 'DB/アプリ更新通知設定';
		noticeIcon.appendChild(iconHint);
		const iconUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
		const iconId = noticeRegistered ? 'bell-off' : 'bell';
		iconUse.setAttributeNS('http://www.w3.org/1999/xlink', 'href', `icons.svg#${iconId}`);
		noticeIcon.appendChild(iconUse);
		notice.appendChild(noticeIcon);
		titleBar.appendChild(notice);

		// 💡 【追記】PWA（スタンドアロン）ウィンドウで起動している場合のデスクトップ向け案内バー
		if (window.matchMedia('(display-mode: standalone)').matches) {
			const ua = navigator.userAgent.toLowerCase();
			let browserInstruction = '';

			// ブラウザの識別とメッセージの切り分け
			if (ua.includes('edg/')) {
				// ── Edge 専用の案内 ──
				browserInstruction = `
					右上の <strong style="font-size: 15px;">ⵈ</strong> メニューから
					<strong>「その他のツール ＞ Microsoft Edge で開く」</strong> を選択して、ブラウザ表示に切り替えてください。
				`;
			} else if (ua.includes('chrome/') || ua.includes('chromium/')) {
				// ── Chrome 専用の案内 ──
				browserInstruction = `
					右上の <strong style="font-size: 15px;">ⵗ</strong> メニューから
					<strong>「アプリ情報 ＞ 設定」</strong>を選択し、<strong>「ウインドウとして開く」をオフ</strong>に切り替えて再起動してください。
				`;
			} else {
				// ── その他のブラウザ（念のためのフォールバック） ──
				browserInstruction = `
					右上のメニュー(<strong style="font-size: 15px;">ⵈ</strong> 等)から<strong>「ブラウザで開く」</strong>等の項目を選択し、通常のブラウザ表示に切り替えてください。
				`;
			}
			const banner = document.createElement('div');
			banner.id = 'pwa-desktop-guide-banner'; // 💡 削除できるようにIDを付与
			banner.style = "position:fixed; top:0; left:0; width:100%; background:#1f3e92; color:#fff; text-align:center; padding:12px; z-index:9999; font-family:sans-serif; box-shadow:0 4px 10px rgba(0,0,0,0.2); font-size:14px; line-height:1.5;";
			banner.innerHTML = `
				<span style="font-weight:bold;">💻 デスクトップ環境では、通常のブラウザウィンドウ（タブ表示）での利用が最適です。</span><br>
				<span style="font-size:12px; opacity:0.9;">${browserInstruction}</span>
			`;
			document.body.prepend(banner);
			// バナーの高さ分、コンテンツとタイトルバー全体の余白を下げる
			const bannerHeight = banner.getBoundingClientRect().height;
			document.body.style.paddingTop = bannerHeight + 'px';

			// 💡 表示モード（display-mode）の変更を監視するリスナーを登録
			const displayModeMql = window.matchMedia('(display-mode: standalone)');
			const handleDisplayModeChange = (e) => {
				// standalone（PWAウインドウ）でなくなった場合（＝ブラウザに切り替わった場合）
				if (!e.matches) {
					const targetBanner = document.getElementById('pwa-desktop-guide-banner');
					if (targetBanner) {
						targetBanner.remove(); // バナーを削除
						document.body.style.paddingTop = ""; // 余白を元通りにリセット
					}
					// リスナー自体も用済みなので解除
					displayModeMql.removeEventListener('change', handleDisplayModeChange);
				}
			};
			displayModeMql.addEventListener('change', handleDisplayModeChange);

			// バナークリックでバナー解除
			banner.addEventListener('click', (e) => {
				// 表示モード変更監視リスナー解除
				displayModeMql.removeEventListener('change', handleDisplayModeChange);
				banner.remove();
				document.body.style.paddingTop = "";
			});
		}

		function setCautionClass() {
			const a = caution.querySelector('a');
			const accepted = localStorage.getItem('caution') || false;
			a.className = accepted ? 'accepted' : 'unaccepted';
		}

		caution.addEventListener('click', () => {
			localStorage.removeItem('caution');
			setCautionClass();
			openCautionDialog();
		});

		// 通知ボタンクリック時の処理
		notice.addEventListener('click', () => {
			showNotificationDialog()
		});

		// 現在のタブ名を表示
		const currentTabName = document.createElement('span');
		currentTabName.className = 'current-tab-name';
		currentTabName.textContent = currentTab ? currentTab.name : '';
		tabHeader.appendChild(currentTabName);

		// 「＋」ボタンを追加
		const addButton = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		addButton.classList.add('add-tab-button');
		addButton.classList.add('svg_button');
		const hint = document.createElementNS('http://www.w3.org/2000/svg', 'title');
		hint.textContent = '新しいタブを開く';
		addButton.appendChild(hint);
		const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
		use.setAttributeNS('http://www.w3.org/1999/xlink', 'href', 'icons.svg#plus');
		addButton.appendChild(use);
		tabHeader.appendChild(addButton);

		// ダイアログ要素を生成
		const dialog = document.createElement('dialog');
		dialog.id = 'tab-menu';
		dialog.className = 'menu-dialog';
		dialog.style.outline = 'none'; // 初回表示時（フォーカス時）の太い外郭線を消す
		dialog.innerHTML = `
			<div class="menu-container">
				<ul id="menu-list" class="menu-list"></ul>
			</div>
			<form method="dialog">
				<span>新しく開くタブを選択</span><button style="outline:none;">閉じる</button>
			</form>
		`;
		document.body.appendChild(dialog);

		// ダイアログのメニューリストを生成
		const menuList = dialog.querySelector('#menu-list');
		tabs.forEach(option => {
			const item = document.createElement('li');
			item.className = 'menu-item';
			item.innerHTML = `<div class="menu-item-name">${option.name}</div><div class="menu-item-title">${option.title}</div>`;
			item.addEventListener('click', () => {
				let handler = option.handler;
				// file プロパティがなく、名前が「ローカル」ならデフォルトのファイル選択ハンドラを設定
				if (!handler && !option.file && option.name === 'ローカル') {
					handler = () => {
						const fileInput = document.createElement('input');
						fileInput.type = 'file';
						fileInput.accept = '.html';
						fileInput.className = 'hidden';
						fileInput.addEventListener('change', (e) => {
							const file = e.target.files[0];
							if (file) handleLocalFileSelection(file);
							fileInput.remove();
						});
						document.body.appendChild(fileInput);
						fileInput.click();
					};
				}

				if (handler) {
					handler();
				} else if (option.file) {
					window.open(option.file, tabExecuted ? '_blank' : '_self');
				}
				dialog.close();
			});
			menuList.appendChild(item);
		});

		// 「＋」ボタンでダイアログを開く
		addButton.addEventListener('click', () => {
			dialog.showModal();
		});

		// ダイアログの外側をクリックしたときに閉じる
		dialog.addEventListener('click', (event) => {
			if (event.target === dialog) {
				dialog.close();
			}
		});
	}

	// ローダー画面設定
	const loading = document.getElementById('loading');
	if (loading) {
		loading.id = 'loading';
		const loader = document.createElement('div');
		loader.classList.add('loader');
		loading.appendChild(loader);
		const msg = document.createElement('p');
		loading.appendChild(msg);
		const wait = document.createElement('p');
		wait.innerHTML = 'しばらくお待ちください。';
		loading.appendChild(wait);
	}

	// conditionPane が存在すれば conditionPane 開閉機能設定
	document.getElementById('sideToggler')?.remove(); // #sideToggler があれば削除
	const conditionPane = document.getElementById('conditionPane');
	if (conditionPane) {
		const sideToggler = document.createElement('div');
		sideToggler.id = 'sideToggler';
		sideToggler.title = 'サイドバーを開閉';
		sideToggler.innerHTML = '◀▶';
		conditionPane.parentNode.insertBefore(sideToggler, conditionPane);

		// サイドバー開閉イベントハンドラ
		sideToggler.addEventListener('click', () => {
			sideToggler.classList.toggle('closed');
			conditionPane.classList.toggle('closed');
			document.querySelector('.splitter')?.classList.toggle('closed');
		});
	}

	// resultTop が存在すれば resultTop 開閉機能設定
	document.getElementById('topToggler')?.remove(); // #topToggler があれば削除
	const resultTop = document.getElementById('resultTop');
	if (resultTop) {
		const topToggler = document.createElement('div');
		topToggler.id = 'topToggler';
		topToggler.title = '結果ペイン上部を開閉';
		topToggler.innerHTML = '▲▼';
		resultTop.parentNode.insertBefore(topToggler, resultTop);

		// トップ開閉機イベントハンドラ
		topToggler.addEventListener('click', () => {
			topToggler.classList.toggle('closed');
			resultTop.classList.toggle('closed');
		});
	}

	// conditionPane, resultpane が存在すれば、リサイズ機能設定
	//const conditionPane = document.getElementById('conditionPane');
	const resultPane = document.getElementById('resultPane');

	if (conditionPane && resultPane) {
		const splitter = document.createElement('div');
		splitter.classList.add('splitter');
		conditionPane.parentNode.insertBefore(splitter, resultPane);

		// 保存された幅の復元
		const sidebarWidth = localStorage.getItem('sidebarWidthRestore') || '0';
		const fileName = window.location.pathname.split('/').pop();
		const widthKey = `conditionPaneWidth_${fileName}`;
		const savedWidth = localStorage.getItem(widthKey);
		if (sidebarWidth === '1' && savedWidth) {
			conditionPane.style.width = savedWidth;
			conditionPane.style.flex = 'none';
		}

		let isResizing = false;

		splitter.addEventListener('mousedown', function(e) {
			isResizing = true;
			splitter.classList.add('dragging');
			document.body.style.cursor = 'col-resize';
			document.body.style.userSelect = 'none'; // テキスト選択防止
		});

		document.addEventListener('mousemove', function(e) {
			if (!isResizing) return;
			const newWidth = e.clientX - conditionPane.getBoundingClientRect().left;
			conditionPane.style.width = newWidth + 'px';
			conditionPane.style.flex = 'none';
		});

		document.addEventListener('mouseup', function(e) {
			if (isResizing) {
				isResizing = false;
				splitter.classList.remove('dragging');
				document.body.style.cursor = '';
				document.body.style.userSelect = '';

				// 幅の保存
				if (sidebarWidth === '1') localStorage.setItem(widthKey, conditionPane.style.width);
			}
		});

		// タッチイベント
		let startTouchClientX;
		let startTouchWidth;

		const onTouchMove = function(e) {
			if (!isResizing) return;
			e.preventDefault(); // デフォルトのスクロール動作を防止
			const newWidth = startTouchWidth + (e.touches[0].clientX - startTouchClientX);
			conditionPane.style.width = newWidth + 'px';
			conditionPane.style.flex = 'none';
		};

		const onTouchEnd = function() {
			if (isResizing) {
				isResizing = false;
				splitter.classList.remove('dragging');
				document.body.style.userSelect = ''; // テキスト選択防止を解除
				if (sidebarWidth === '1') localStorage.setItem(widthKey, conditionPane.style.width);
				document.removeEventListener('touchmove', onTouchMove);
				document.removeEventListener('touchend', onTouchEnd);
			}
		};

		splitter.addEventListener('touchstart', function(e) {
			e.preventDefault(); // デフォルトのタッチ動作 (スクロールなど) を防止
			isResizing = true;
			splitter.classList.add('dragging');
			document.body.style.userSelect = 'none'; // テキスト選択防止
			startTouchClientX = e.touches[0].clientX;
			startTouchWidth = conditionPane.offsetWidth;
			document.addEventListener('touchmove', onTouchMove, { passive: false }); // passive: false で preventDefault を有効にする
			document.addEventListener('touchend', onTouchEnd);
		});
	}

	// conditionPane に #h-splitter が存在すれば、リサイズ機能設定 (タッチ対応)
	if (conditionPane) {
		const splitterH = conditionPane.querySelector('#h-splitter');
		const topPane = splitterH?.previousElementSibling;
		if (splitterH && topPane) {
			let topPaneTop;
			let offsetInSplitter;

			const onMoveH = (e) => {
				e.preventDefault(); // デフォルトのスクロール動作を防止
				const clientY = e.touches ? e.touches[0].clientY : e.clientY;
				const newHeight = clientY - topPaneTop - offsetInSplitter;
				topPane.style.height = newHeight + 'px';
			};
			const onEndH = () => {
				document.removeEventListener('mousemove', onMoveH);
				document.removeEventListener('mouseup', onEndH);
				document.removeEventListener('touchmove', onMoveH);
				document.removeEventListener('touchend', onEndH);
			};

			// マウスイベント
			splitterH.addEventListener('mousedown', function(e) {
				e.preventDefault();
				topPaneTop = topPane.getBoundingClientRect().top;
				offsetInSplitter = e.clientY - splitterH.getBoundingClientRect().top;
				document.addEventListener('mousemove', onMoveH);
				document.addEventListener('mouseup', onEndH);
			});

			// タッチイベント
			splitterH.addEventListener('touchstart', function(e) {
				e.preventDefault(); // デフォルトのタッチ動作 (スクロールなど) を防止
				topPaneTop = topPane.getBoundingClientRect().top;
				offsetInSplitter = e.touches[0].clientY - splitterH.getBoundingClientRect().top;
				document.addEventListener('touchmove', onMoveH, { passive: false }); // passive: false で preventDefault を有効にする
				document.addEventListener('touchend', onEndH);
			});
		}
	}

	// 注意事項未承諾の場合、resultPane に注意事項を表示
	openCautionDialog();

});
