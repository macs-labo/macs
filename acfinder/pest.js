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

			this.button.addEventListener('click', () => this.onExecute(true));
			this.button.addEventListener('mousedown', (e) => {
				if (document.activeElement === this.input) e.preventDefault();
			});

			this.input.addEventListener('change', (e) => this.onExecute(e.isTrusted));

			this.input.addEventListener('focus', () => {
				this.render(this.input.value);
			});
			this.input.addEventListener('click', () => {
				if (this.listEl && this.listEl.classList.contains('hidden')) {
					this.render(this.input.value);
				}
			});

			this.input.addEventListener('input', (e) => {
				const val = e.target.value;
				if (val === '') {
					if (typeof isMobile === 'undefined' || !isMobile) {
						this.onExecute(false);
					} else {
						this.button.textContent = defaultBtnText;
					}
					this.render('');
				} else {
					if (this.button.textContent === '解除') {
						this.button.textContent = defaultBtnText;
					}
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
 * 病害虫リスト管理クラス
 */
class PestListManager {
	constructor(wrapperSelector, onChangeCallback) {
		this.wrapper = document.querySelector(wrapperSelector);
		this.onChangeCallback = onChangeCallback;
		this.checkedPests = []; // 選択された病害虫リスト [{id, byochu}]
		this.pests = [];        // 現在表示されている病害虫データ

		this.isFiltering = false;
		this.container = null;
		this.filterInput = null;
		this.filterButton = null;
		this.filterCategory = null;
		this.clearAllCheckbox = null;
		this.sortSelect = null;
		this.onSearch = null; // 追加：外部検索用コールバック
		this.idSuffix = '';
	}

  /**
	 * UIの初期化とイベントリスナーの登録
	 * @param {Object} options { title: string, showCategory: boolean, onSearch: function }
	 */
	init(options = {}) {
		if (!this.wrapper) return;

		this.reset();

		this.idSuffix = this.wrapper.id || Math.random().toString(36).substring(2, 11);
		const showCategory = options.showCategory !== false;
		const title = options.title || '病害虫名等選択';
		this.onSearch = options.onSearch;
		const btnText = '絞込';

		const categoryHtml = !showCategory ? '' : `
			<select name="byochuSelect">
				<option value="" selected>全　全て</option>
				<option value="1">病　病害</option>
				<option value="2">虫　害虫</option>
				<option value="3">草　雑草</option>
				<option value="4">鳥　鳥獣</option>
				<option value="5">他　その他</option>
			</select>`;

		this.wrapper.innerHTML = `
			<h3>${title}</h3>
			<form class="inputbar" onsubmit="return false">
				${categoryHtml}
				<input type="text" name="byochuInput" placeholder="病害虫名等で絞込" autocomplete="off" />
				<button type="button" name="byochuButton">${btnText}</button>
			</form>
			<div class="allItemsContainer operator">
				<div class="checkListItem">
					<input type="checkbox" id="pestAllClear_${this.idSuffix}" disabled/><label for="pestAllClear_${this.idSuffix}">全解除</label>
				</div>
				<div>
					<span>並替:</span>
					<select name="pestSort">
						<option value="idbyochu" selected>ID順</option>
						<option value="betsumei">読順</option>
					</select>
				</div>
			</div>
			<div class="list-box no-swipe">
				<div class="pest-list-container"></div>
			</div>
		`;

		this.wrapper.classList.remove('hidden');

		this.container = this.wrapper.querySelector('.pest-list-container');
		this.filterInput = this.wrapper.querySelector('input[name="byochuInput"]');
		this.filterButton = this.wrapper.querySelector('button[name="byochuButton"]');
		this.filterCategory = this.wrapper.querySelector('select[name="byochuSelect"]');
		this.clearAllCheckbox = this.wrapper.querySelector(`#pestAllClear_${this.idSuffix}`);
		this.sortSelect = this.wrapper.querySelector('select[name="pestSort"]');

		this._setupListeners();

		// 初期全件取得（外部検索が定義されている場合、キーワード空で実行）
		if (this.onSearch) {
			this.onSearch('', '');
		}
	}

	_setupListeners() {
		this.historyHelper = new FilterHistoryHelper(
			this.filterInput,
			this.filterButton,
			(saveHistory) => this._handleFilter(saveHistory),
			{ storageKey: 'pestFilterHistory', downward: true }
		);

		// 区分フィルター
		if (this.filterCategory) {
			this.filterCategory.addEventListener('change', () => this._handleFilter(false));
		}

		// 全解除
		this.clearAllCheckbox.addEventListener('change', () => this.clearAll());

		// ソート
		this.sortSelect.addEventListener('change', () => this.sort(this.sortSelect.value));
	}

	/**
	 * コンテナに対するイベントデリゲーション
	 */
	_setupDelegatedListeners() {
		this.container.addEventListener('change', (e) => {
			const target = e.target;
			if (target && target.type === 'checkbox' && target.dataset.id) {
				const id = target.dataset.id;
				if (target.checked) {
					this.checkedPests.push({ id: id, byochu: target.value });
				} else {
					this.checkedPests = this.checkedPests.filter(p => p.id !== id);
				}
				this.clearAllCheckbox.checked = this.checkedPests.length > 0;
				this.clearAllCheckbox.disabled = this.checkedPests.length === 0;
				if (this.onChangeCallback) this.onChangeCallback(this.checkedPests);
			}
		});
	}

	async _handleFilter(saveHistory = true) {
		if (this.isFiltering) return;
		this.isFiltering = true;
		const btnText = '絞込';

		if (this.filterButton && this.filterButton.textContent === '解除' && this.filterInput) {
			this.filterInput.value = '';
		}

		// 絞り込み中に例外が起きても、表示と状態が残らないようにする
		try {
			if (typeof waiting === 'function') await waiting(true, '絞り込み中...');
			const val = this.filterInput ? this.filterInput.value : '';
			const isNoData = this.filter(val, this.filterCategory?.value || '');
			if (this.historyHelper) this.historyHelper.hide();

			// 1件以上ヒットし、ユーザー操作による検索の場合のみ履歴保存
			if (saveHistory && val.trim() !== '' && !isNoData && this.historyHelper) {
				this.historyHelper.save(val);
			}

			if (this.filterButton && this.filterInput) {
				this.filterButton.textContent = val.trim() === '' ? btnText : '解除';
			}
			if (this.filterButton.textContent === '解除') this.filterInput.blur(); // フォーカスを外す
		} finally {
			if (typeof waiting === 'function') await waiting(false);
			this.isFiltering = false;
		}
	}

	/**
	 * 状態をリセットする
	 * @param {boolean} hidden trueの場合、要素を非表示にする
	 */
	reset(hidden = false) {
		this.pests = [];
		this.checkedPests = [];
		if (this.container) this.container.innerHTML = '';
		if (this.clearAllCheckbox) {
			this.clearAllCheckbox.checked = false;
			this.clearAllCheckbox.disabled = true;
		}
		if (hidden && this.wrapper) this.wrapper.classList.add('hidden');
	}

	/**
	 * リストを更新・描画する
	 * @param {Array} pests [{idbyochu, byochu, betsumei, cid}]
	 * @param {boolean} silent trueの場合、コールバックを実行しない
	 */
	async update(pests, silent = false) {
		await waiting(true, '病害虫リスト更新中...');
		try {
			this.pests = pests;
			if (this.wrapper) this.wrapper.classList.remove('hidden');
			this.checkedPests = []; // リスト更新時は選択をリセット

			// 初回のみデリゲーションリスナーを設定
			if (!this.container.dataset.listenerSet) {
				this._setupDelegatedListeners();
				this.container.dataset.listenerSet = 'true';
			}

			this.render();

			// フィルターとソートの状態を維持
			if (this.filterInput) {
				this.filter(this.filterInput.value, this.filterCategory?.value || '');
			}
			if (this.sortSelect) {
				this.sort(this.sortSelect.value);
			}

			if (!silent && this.onChangeCallback) this.onChangeCallback(this.checkedPests);

			// 全解除ボタンの更新
			if (this.clearAllCheckbox) {
				this.clearAllCheckbox.checked = false;
				this.clearAllCheckbox.disabled = true;
			}
		} finally {
			await waiting(false);
		}
	}

	/**
	 * DOM描画
	 */
	render() {
		if (!this.container) return;
		let subid = 0;
		const html = this.pests.map(pest => {
			let id = String(pest.idbyochu);
			if (id === '59999999') id = id + '_' + subid++;
			const name = pest.byochu;
			const ruby = pest.betsumei !== null ? pest.betsumei : name === '添加' ? 'てんか' : name;
			const hint = `${name} / ${ruby}`;
			const filter = (name + ':' + ruby).toLowerCase();
			const isGroup = id.endsWith('%') ? ' pestGroup' : '';
			const inputId = `pest_${this.idSuffix}_${id}`;
			return `<div class="checkListItem${isGroup}" title="${hint}">` +
					`<input type="checkbox" value="${name}" id="${inputId}" data-id="${id}" data-ruby="${ruby}" data-filter=":${filter}:">` +
					`<label for="${inputId}">${name}</label>` +
					`</div>`;
		}).join('') + '<p class="nodata hidden">該当する病害虫が見つかりませんでした。</p>';

		this.container.innerHTML = html;
	}

	/**
	 * 全解除
	 */
	clearAll() {
		this.container.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
		this.checkedPests = [];
		this.clearAllCheckbox.checked = false;
		this.clearAllCheckbox.disabled = true;
		if (this.onChangeCallback) this.onChangeCallback(this.checkedPests);
	}

	// pests で渡された病害虫をリストボックス UI と同期
	async syncCheckState(pests = '') {
		if (!pests) return;
		pests = pests.replaceAll(',', ' ').replace(/\s+/g, ' ');

		// checkedPests 及びチェックボックスの設定
		const reArray = pests.toHan().split(' ').filter(Boolean).map(pest => new RegExp(this._escapeRegExp(pest), 'i'));
		this.checkedPests = [];
		this.container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
			cb.checked = false;
			const target = ':' + cb.value.toHan() + ':';
			if (reArray.some(re => re.test(target))) {
				this.checkedPests.push({ id: cb.dataset.id, byochu: cb.value });
				cb.checked = true;
			}
		});
		if (this.isGlobal) window.checkedPests = this.checkedPests;

		// clearAll チェックボックスの設定
		this.clearAllCheckbox.checked = this.checkedPests.length > 0;
		this.clearAllCheckbox.disabled = !this.clearAllCheckbox.checked;

		// filter() 実行
		this.filterInput.value = pests;
		await this._handleFilter(false);
	}

	_escapeRegExp(str) {
		return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	// 絞込語を正規表現に変換する。入力中のメタキャラクタはエスケープして文字そのものとして扱う
	_toRegExpSource(term) {
		return strconv(this._escapeRegExp(term), 'r');
	}

	/**
	 * 絞り込み実行
	 * @param {String} inputText 絞込文字列（空白区切り可）
	 * @param {String} catId 区分ID
	 */
	filter(inputText = '', catId = '') {
		// 空白区切りの語ごとに変換してから OR で連結する
		// ローマ字変換で「.」が「。」になるため、正規表現の記号に戻す
		const filterText = strNormalize(inputText).replaceAll('。', '.').split(' ').filter(Boolean).map(term => this._toRegExpSource(term)).join('|');
		const reFilter = new RegExp(filterText);

		let isNoData = true;
		this.container.querySelectorAll('.checkListItem').forEach(item => {
			const cb = item.querySelector('input');
			const matchesCat = catId === '' || cb.dataset.id.startsWith(catId);
			const target = strconv(cb.dataset.filter); // 名称とよみがな(ひらがな)が含まれている
			const matchesText = !filterText || target.match(reFilter);

			const visible = matchesCat && matchesText;
			item.classList.toggle('hidden', !visible);
			item.classList.toggle('categoryHidden', !matchesCat);
			if (visible) isNoData = false;
		});
		this.container.querySelector('.nodata')?.classList.toggle('hidden', !isNoData);
		return isNoData;
	}

	/**
	 * 並べ替え実行
	 * @param {String} mode 'idbyochu' | 'betsumei'
	 */
	sort(mode) {
		const items = Array.from(this.container.querySelectorAll('.checkListItem'));
		items.sort((a, b) => {
			const cbA = a.querySelector('input');
			const cbB = b.querySelector('input');
			if (mode === 'idbyochu') {
				// ID順（文字列比較、'%'を含む可能性があるため）
				return cbA.dataset.id.localeCompare(cbB.dataset.id, 'ja');
			} else {
				// 読順（データ属性のルビ優先）
				const nameA = cbA.dataset.ruby || cbA.value;
				const nameB = cbB.dataset.ruby || cbB.value;
				return nameA.localeCompare(nameB, 'ja');
			}
		});
		items.forEach(item => this.container.appendChild(item));
		const nodata = this.container.querySelector('.nodata');
		if (nodata) this.container.appendChild(nodata);
	}
}
