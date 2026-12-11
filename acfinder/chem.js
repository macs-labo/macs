/**
 * フィルター履歴管理ヘルパークラス（PCキーボード上下選択・タッチ選択/削除対応）
 */
class FilterHistoryHelper {
	constructor(inputEl, buttonEl, onExecuteCallback, options = {}) {
		this.input = inputEl;
		this.button = buttonEl;
		this.onExecute = onExecuteCallback;
		this.storageKey = options.storageKey || 'filterHistory';
		this.maxItems = options.maxItems || 30;
		this.downward = options.downward !== false; // デフォルトは下方向展開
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
			this.listEl.className = 'cross-filter-history hidden';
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
			// 容量制限等は無視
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
				e.preventDefault(); // input の blur を抑止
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
}

/**
 * 薬剤リスト管理クラス
 */
class ChemListManager {
	constructor(wrapperSelector, onChangeCallback) {
		this.wrapper = document.querySelector(wrapperSelector);
		this.onChangeCallback = onChangeCallback;
		this.selectedChem = null;
		this.itemRenderer = null;
		this.chems = [];
		this.isFiltering = false;
		this.autoSelect = false;
		this.container = null;
		this.filterInput = null;
		this.filterButton = null;
		this.filterCategory = null;
		this.historyHelper = null;
		this.idSuffix = '';
	}

	/**
	 * UIの初期化
	 * @param {Object} options { title: string, showCategory: boolean, autoSelect: boolean, placeholder: string }
	 */
	init(options = {}) {
		if (!this.wrapper) return;
		const placeholder = options.placeholder || '時期・方法・系統名等で絞込';
		const showCategory = options.showCategory === true;
		this.autoSelect = options.autoSelect === true;
		this.idSuffix = this.wrapper.id || Math.random().toString(36).substr(2, 9);
		this.title = options.title || '薬剤選択';
		const btnText = '絞込';

		const categoryHtml = !showCategory ? '' :  `
			<select name="yakuzaiSelect">
				<option value="" selected>全　全て</option>
				<option value="殺菌">菌　殺菌剤</option>
				<option value="殺(線?虫|ダニ)|誘引">虫　殺虫剤</option>
				<option value="除草">草　除草剤</option>
				<option value="成長調整|植調">調　植調剤</option>
				<option value="肥料">肥　農薬肥料</option>
				<option value="殺そ">鼠　殺そ剤</option>
				<option value="その他">他　その他</option>
			</select>`;

		this.wrapper.innerHTML = `
			<h3>${this.title}</h3>
			<form class="inputbar" onsubmit="return false">
				${categoryHtml}
				<input type="text" name="yakuzaiInput" placeholder="${placeholder}" autocomplete="off" />
				<button type="button" name="yakuzaiButton">${btnText}</button>
			</form>
			<div class="list-box no-swipe">
				<div class="chem-list-container">
					<p class="nodata hidden">該当する薬剤が見つかりませんでした。</p>
				</div>
			</div>
		`;

		this.container = this.wrapper.querySelector('.chem-list-container');
		this.filterInput = this.wrapper.querySelector('input[name="yakuzaiInput"]');
		this.filterButton = this.wrapper.querySelector('button[name="yakuzaiButton"]');
		this.filterCategory = this.wrapper.querySelector('select[name="yakuzaiSelect"]');

		this._setupListeners();
	}

	_setupListeners() {
		if (!this.filterButton || !this.filterInput) return;

		this.historyHelper = new FilterHistoryHelper(
			this.filterInput,
			this.filterButton,
			(saveHistory) => this._handleFilter(saveHistory),
			{ storageKey: 'chemListFilterHistory', downward: true }
		);

		// 区分フィルター
		if (this.filterCategory) {
			this.filterCategory.addEventListener('change', () => this._handleFilter(false));
		}
	}

	async _handleFilter(saveHistory = true) {
		if (this.isFiltering) return;
		this.isFiltering = true;
		const defaultBtnText = '絞込';

		if (this.filterButton && this.filterButton.textContent === '解除' && this.filterInput) {
			this.filterInput.value = '';
		}

		// 絞り込み中に例外が起きても、表示と状態が残らないようにする
		let visibleCount = 0;
		try {
			if (typeof waiting === 'function') await waiting(true, '絞り込み中...');
			const val = this.filterInput ? this.filterInput.value : '';
			visibleCount = this.filter(val, this.filterCategory?.value || '');
			if (this.historyHelper) this.historyHelper.hide();

			// 結果が1件以上あり、ユーザー操作による検索の場合のみ履歴保存
			if (saveHistory && val.trim() !== '' && visibleCount > 0 && this.historyHelper) {
				this.historyHelper.save(val);
			}

			if (this.filterButton && this.filterInput) {
				this.filterButton.textContent = val.trim() === '' ? defaultBtnText : '解除';
			}
			if (this.filterButton.textContent === '解除') this.filterInput.blur(); // フォーカスを外す
		} finally {
			if (typeof waiting === 'function') await waiting(false);
			this.isFiltering = false;
		}
		// フィルタリング結果が 1 で、autoSelect オプションが true の場合、そのアイテムを自動選択
		if (visibleCount === 1 && this.autoSelect) {
			const selected = this.container.querySelector('.checkListItem:not(.hidden)>input');
			selected.checked = true;
			const changeEvent = new Event('change', { bubbles: true });
			await selected.dispatchEvent(changeEvent);
		}
	}

	/**
	 * リストを更新・描画する
	 * @param {Array} chems [{tsusho, tekiyo, keywords}]
	 * @param {Function} itemRenderer カスタムレンダラー関数 (row) => htmlString
	 */
	async update(chems, itemRenderer = null) {
		await waiting(true, '薬剤リスト更新中...');
		try {
			this.chems = chems;
			this.itemRenderer = itemRenderer;
			this.selectedChem = null;
			this.render();

			// フィルターの状態を維持
			if (this.filterInput) {
				this.filter(this.filterInput.value, this.filterCategory?.value || '');
			}

			if (this.onChangeCallback) this.onChangeCallback(null);
		} finally {
			await waiting(false);
		}
	}

	render() {
		if (!this.container) return;
		const countSpan = `<span class="count">(${this.chems.length}/${this.chems.length})</span>`;
		this.wrapper.querySelector('h3').innerHTML = `${this.title} ${countSpan}`;

		const defaultRenderer = (row) => {
			const name = row.tsusho;
			const tekiyo = row.tekiyo;
			const info = `${tekiyo}|${row.keywords}`;
			const inputId = `chem_${this.idSuffix}_${name}`;
			return `<div class="checkListItem" data-info="${name}|${info}" title="${name}">` +
				`<input type="radio" name="chemSelect_${this.idSuffix}" value="${name}" id="${inputId}">` +
				`<label for="${inputId}"><em>${name}</em><br><small>${info}</small></label>` +
				`</div>`;
		};

		const renderer = this.itemRenderer || defaultRenderer;

		const html = this.chems.map(row => renderer(row)).join('') + '<p class="nodata hidden">該当する薬剤が見つかりませんでした。</p>';

		this.container.innerHTML = html;

		// ラジオボタンの変更イベント
		this.container.querySelectorAll('input[type="radio"]').forEach(radio => {
			radio.addEventListener('change', (e) => {
				this.selectedChem = e.target.value;
				if (this.onChangeCallback) this.onChangeCallback(this.selectedChem);
			});
		});
	}

	filter(inputText = '', catText = '') {
		// 絞込語を正規表現に変換する。入力中のメタキャラクタはエスケープして文字そのものとして扱う
		const toRegExpSource = (term, opt) => strconv(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opt);

		// 1. 半角化・'|' 前後の空白詰めを行い、スペース区切り（AND単位）に分割
		const hanText = inputText.toHan().trim().replace(/\s*\|\s*/g, '|');
		const andTerms = hanText.split(/\s+/).filter(Boolean);

		// 2. 各AND単位の中を '|' で分割し、ORパターン正規表現を生成
		const regexes = andTerms.map(andTerm => {
			const orTerms = andTerm.split('|').filter(Boolean);
			const patterns = orTerms.map(term => {
				const org = toRegExpSource(term, 'c');
				// ローマ字変換で「.」が「。」になるため、正規表現の記号に戻す
				const hiraNorm = strNormalize(term).replaceAll('。', '.');
				const hira = toRegExpSource(hiraNorm, 'r') || org;
				return `${org}|${hira}`;
			});
			return new RegExp(`(?:${patterns.join('|')})`);
		});

		const catRegex = catText === '' ? null : new RegExp(catText);

		let isNoData = true;
		let visibleCount = 0;
		let currentGroup = null;
		let currentGroupVisibleCount = 0;

		// 前のグループの表示/非表示を確定するヘルパー
		const finalizeGroup = () => {
			if (!currentGroup) return;
			const isVisible = currentGroupVisibleCount > 0;
			currentGroup.classList.toggle('hidden', !isVisible);
			currentGroup.classList.toggle('categoryHidden', !isVisible);
		};

		this.container.querySelectorAll('.checkListItem').forEach(item => {
			// グループヘッダーの場合
			if (item.hasAttribute('data-group')) {
				finalizeGroup();
				currentGroup = item;
				currentGroupVisibleCount = 0;
				// ヘッダーは一旦非表示にしておき、配下に表示アイテムがあれば後で表示する
				item.classList.add('hidden', 'categoryHidden');
				return;
			}

			// 通常アイテムの判定
			// カテゴリーマッチ判定
			const matchesCat = !catRegex || catRegex.test(item.dataset.info);
			// テキストマッチ判定 (空白AND / |OR検索)
			// data-extra は文字絞込のみの対象(区分の判定には使わない)
			const target = strconv(item.dataset.extra ? `${item.dataset.info}|${item.dataset.extra}` : item.dataset.info);
			const matchesText = regexes.length === 0 || regexes.every(re => re.test(target));

			const visible = matchesCat && matchesText;
			item.classList.toggle('hidden', !visible);
			item.classList.toggle('categoryHidden', !matchesCat);

			if (visible) {
				isNoData = false;
				visibleCount++;
				if (currentGroup) {
					currentGroupVisibleCount++;
				}
			}
		});
		// 最後のグループを確定
		finalizeGroup();

		this.container.querySelector('.nodata')?.classList.toggle('hidden', !isNoData);
		const countEl = this.wrapper.querySelector('h3 .count');
		if (countEl) {
			countEl.textContent = `(${visibleCount}/${this.chems.length})`;
		}
		return visibleCount;
	}
}

/**
 * 薬剤詳細表示管理クラス
 */
class ChemDetailManager {
	constructor(wrapperSelector) {
		this.wrapper = document.querySelector(wrapperSelector);
		this.container = null;
		this.filterBar = null;
		this.filterInput = null;
		this.filterButton = null;
		this.historyHelper = null;
		this.isFiltering = false;
	}

	/**
	 * UIの初期化
	 * @param {Object} options { title: string, placeholder: string }
	 */
	init(options = {}) {
		if (!this.wrapper) return;
		const title = options.title ? `<h3>${options.title}</h3>` : '';
		const placeholder = options.placeholder || '作物・病害虫・時期・方法等で絞込';

		// wrapper の親コンテナ（.step-scrollable）の直上にフィルターバーを配置
		const parentContainer = this.wrapper.parentElement;
		if (parentContainer) {
			const prevBar = parentContainer.previousElementSibling;
			if (prevBar && prevBar.classList.contains('detail-filter-bar')) {
				prevBar.remove();
			}
			parentContainer.insertAdjacentHTML('beforebegin', `
				<div class="detail-filter-container">
					<form class="inputbar detail-filter-bar no-swipe" onsubmit="return false">
						<input type="text" name="detailFilterInput" placeholder="${placeholder}" autocomplete="off" />
						<button type="button" name="detailFilterButton">絞込</button>
					</form>
				</div>
			`);
			this.filterBar = parentContainer.previousElementSibling;
			this.filterInput = this.filterBar.querySelector('input[name="detailFilterInput"]');
			this.filterButton = this.filterBar.querySelector('button[name="detailFilterButton"]');
			this._setupListeners();
		}

		this.wrapper.innerHTML = `
			${title}
			<div class="chem-detail-container"></div>
		`;
		this.container = this.wrapper.querySelector('.chem-detail-container');
	}

	_setupListeners() {
		if (!this.filterButton || !this.filterInput) return;

		this.historyHelper = new FilterHistoryHelper(
			this.filterInput,
			this.filterButton,
			(saveHistory) => this._handleFilter(saveHistory),
			{ storageKey: 'chemDetailFilterHistory', downward: true }
		);
	}

	async _handleFilter(saveHistory = true) {
		if (this.isFiltering) return;
		this.isFiltering = true;
		const defaultBtnText = '絞込';

		if (this.filterButton && this.filterButton.textContent === '解除' && this.filterInput) {
			this.filterInput.value = '';
		}

		try {
			if (typeof waiting === 'function') await waiting(true, '絞り込み中...');
			const val = this.filterInput ? this.filterInput.value : '';
			const visibleCount = this.filter(val);
			if (this.historyHelper) this.historyHelper.hide();

			// 結果が1件以上あり、ユーザー操作による検索の場合のみ履歴保存
			if (saveHistory && val.trim() !== '' && visibleCount > 0 && this.historyHelper) {
				this.historyHelper.save(val);
			}

			if (this.filterButton && this.filterInput) {
				this.filterButton.textContent = val.trim() === '' ? defaultBtnText : '解除';
				if (this.filterButton.textContent === '解除') this.filterInput.blur();
			}
		} finally {
			if (typeof waiting === 'function') await waiting(false);
			this.isFiltering = false;
		}
	}

	/**
	 * 詳細情報の更新
	 * @param {string} chem 薬剤通称名
	 * @param {string} tableName 使用する適用テーブル名
	 * @param {Array} customSqls オプションのカスタムSQL配列 [{name, target, caption, prefix, query}]
	 */
	async update(chem, tableName = 't_cropTekiyo', customSqls = null) {
		if (!this.container || !chem) return;

		await waiting(true, '詳細情報を取得中...');
		try {
			const defaultSqls = [
				{
					name: 'summary',
					caption: '剤の概要', prefix: '',
					query: `
						with
							t_meisho as (select bango, meisho, tsusho from m_kihon where tsusho = '${chem}' order by bango),
							t_tsushoDaihyo as (select * from t_meisho where meisho = tsusho),
							t_bangoDaihyo as (select * from t_meisho where (select count(*) from t_tsushoDaihyo) = 0 and bango = (select min(bango) as bango from t_meisho group by tsusho)),
							t_daihyo as (select * from t_tsushoDaihyo UNION select * from t_bangoDaihyo),
							t_tazai as (select tsusho, gn_concat('<br>', format('%d %s', bango, meisho)) as tazai from t_meisho where bango <> (select bango from t_daihyo) group by tsusho),
							t_ojas as (select bango, ojas from t_tokusai)
						select format('%d %s', bango, meisho) as meisho,
							iif(shurui like '%'||zaikei||'%', shurui, format('%s [剤型: %s]',shurui,zaikei)) as 種類, dokusei,
							iif(yoto like '%'||koka||'%', yoto, format('%s [効果: %s]', yoto, koka)) as yoto, ojas, torokubi, ryakusho,
							tazai as 同名他剤, replace(chuijiko, '#', '<br>') as 注意事項
						from m_kihon left join suisan using(bango) left join t_tazai using(tsusho) left join t_ojas using(bango) left join seizai using(bango)
						where bango = (select bango from t_daihyo)
					`
				},
				{
					name: 'ingredients',
					caption: '成分カード', prefix: '成分',
					query: `
						select distinct row_number() over(order by (ippanmei)) as idx, ippanmei, nodo, seibun, iso, dokusei, jogai, keito, mid, rackeito, sayoten, sayokiko, fgroup, risk, ojas
						from kihon left join ${tableName} using(tsusho)
						where tsusho = '${chem}' group by ippanmei
					`
				},
				{
					name: 'usage',
					caption: '適用カード', prefix: '適用',
					query: `
						SELECT
							row_number() over(order by (select null)) as idx, sakumotsu, gn_concat(',', ifnull(byochu, mokuteki)) as 病害虫等,
							jiki, kaisu, baisu, ekiryo, hoho, basho, jikan, ondo, dojo, chitai, tekiyaku
						FROM ${tableName}	WHERE tsusho = '${chem}'
						group by sakumotsu, jiki, kaisu, baisu, ekiryo, hoho, basho, jikan, ondo, dojo, chitai, tekiyaku
					`
				}
			];

			// customSqls が指定されている場合、デフォルト設定をベースに置換・追加を行う
			let sqls = defaultSqls;
			if (customSqls && Array.isArray(customSqls)) {
				const usedCustomIndices = new Set();

				// 1. name、target(index/name)、または caption が一致するものを置換
				sqls = defaultSqls.map((def, idx) => {
					const cIdx = customSqls.findIndex(c =>
						(c.name !== undefined && c.name === def.name) ||
						(c.target !== undefined && (c.target === idx || c.target === def.name)) ||
						(c.target === undefined && c.caption && c.caption === def.caption)
					);
					if (cIdx !== -1) {
						usedCustomIndices.add(cIdx);
						return { ...def, ...customSqls[cIdx] };
					}
					return def;
				});

				// 2. 置換に使用されなかったカスタムSQL（新規追加分）を抽出して結合
				const additions = customSqls.filter((c, idx) => !usedCustomIndices.has(idx) && c.caption);
				sqls = [...sqls, ...additions];
			}

			let html = '';
			for (const sqlObj of sqls) {
				console.log(sqlObj.query.replace(/^\t+/gm, ''));
				let result = db.exec(sqlObj.query);
				const cleanedResult = result?.[0] ? cleanSqlResult(result[0]) : null;
				const isUsage = sqlObj.name === 'usage';

				html += isUsage
					? `<h3 data-section="usage">${sqlObj.caption} <span class="count"></span></h3>`
					: `<h3>${sqlObj.caption}</h3>`;

				if (cleanedResult?.values?.length > 0) {
					const cols = cleanedResult.columns;
					const vals = cleanedResult.values;
					vals.forEach(row => {
						if (isUsage) html += '<div class="detail-card usage-card">';
						if (row[0]) {
							html += `<h4 class="row-title no-swipe">${sqlObj.prefix}${row[0]}</h4>`;
						}
						html += '<table class="row-data-table">';
						let rowCount = 0;
						for (let i = 1; i < cols.length; i++) {
							if (row[i] !== null && row[i] !== undefined && row[i] !== '') {
								rowCount++;
								const cls = rowCount % 2 === 0 ? ' class="even-row"' : '';
								let colName = translateColumnName(cols[i]);
								if (colName === '希釈倍数/使用量') colName = String(row[i]).match(/倍|原液/) ? '希釈倍数' : '使用量';
								const valStr = String(row[i]);
								// 適用カードはハイライト復元用に元HTMLを data-raw に保持
								const rawAttr = isUsage ? ` data-raw="${this._escapeAttr(valStr)}"` : '';
								html += `<tr><th${cls}>${colName}</th><td${cls}${rawAttr}>${valStr}</td></tr>`;
							}
						}
						html += '</table>';
						if (isUsage) html += '</div>';
					});
					if (isUsage) {
						html += '<p class="nodata hidden">該当する適用が見つかりませんでした。</p>';
					}
					html += '<div class="bottom-spacer"></div>';
				} else {
					html += '<p>該当する情報が見つかりませんでした。</p>';
				}
			}
			this.container.innerHTML = html;

			// 薬剤切替時はフィルター入力をリセットして全件表示（必要なら filter() に変更可）
			if (this.filterInput) this.filterInput.value = '';
			if (this.filterButton) this.filterButton.textContent = '絞込';
			this.filter('');
		} catch (e) {
			console.error("詳細表示エラー:", e);
		} finally {
			waiting(false);
		}
	}

	/**
	 * 適用カードの絞り込みと一致箇所のハイライト（空白AND ＋ |OR対応）
	 * @param {string} inputText
	 */
	filter(inputText = '') {
		if (!this.container) return 0;
		const cards = this.container.querySelectorAll('.usage-card');
		const totalCount = cards.length;

		// メタキャラクタをエスケープして strconv で正規化
		const toRegExpSource = (term, opt) => strconv(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opt);

		// 1. 半角化・'|' 前後の空白詰めを行い、スペース区切り（AND単位）に分割
		const hanText = inputText.toHan().trim().replace(/\s*\|\s*/g, '|');
		const andTerms = hanText.split(/\s+/).filter(Boolean);

		// 2. 各AND単位の中を '|' で分割し、ORパターン文字列を生成
		const allHighlightPatterns = [];
		const regexes = andTerms.map(andTerm => {
			const orTerms = andTerm.split('|').filter(Boolean);
			const patterns = orTerms.map(term => {
				const org = toRegExpSource(term, 'c');
				const hiraNorm = strNormalize(term).replaceAll('。', '.');
				const hira = toRegExpSource(hiraNorm, 'r') || org;
				return `${org}|${hira}`;
			});
			allHighlightPatterns.push(...patterns);
			return new RegExp(`(?:${patterns.join('|')})`);
		});

		// ハイライト用正規表現（ORで指定されたすべての語をまとめてハイライト）
		const combinedRegex = allHighlightPatterns.length > 0
			? new RegExp(`(${allHighlightPatterns.join('|')})`, 'g')
			: null;

		let visibleCount = 0;

		cards.forEach(card => {
			if (!card.dataset.searchText) {
				card.dataset.searchText = strconv(card.textContent);
			}
			const visible = regexes.length === 0 || regexes.every(re => re.test(card.dataset.searchText));
			card.classList.toggle('hidden', !visible);

			if (visible) {
				visibleCount++;
				card.querySelectorAll('td[data-raw]').forEach(td => {
					const rawHtml = td.dataset.raw;
					td.innerHTML = combinedRegex
						? this._highlightHtml(rawHtml, combinedRegex)
						: rawHtml;
				});
			}
		});

		const nodataEl = this.container.querySelector('.nodata');
		if (nodataEl) {
			nodataEl.classList.toggle('hidden', totalCount === 0 || visibleCount > 0);
		}
		const countEl = this.container.querySelector('h3[data-section="usage"] .count');
		if (countEl && totalCount > 0) {
			countEl.textContent = `(${visibleCount}/${totalCount})`;
		}

		// スクロール位置を先頭に戻す
		const scrollContainer = this.wrapper.parentElement;
		if (scrollContainer && scrollContainer.classList.contains('step-scrollable')) {
			scrollContainer.scrollTop = 0;
		}

		return visibleCount;
	}

	/**
	 * HTMLタグ（<br>等）を壊さずにテキスト部分のみハイライトする
	 * strconv による文字数変化（濁点結合・全半角変換等）でも位置ズレしないようマッピングを行う
	 */
	_highlightHtml(htmlStr, regex) {
		return htmlStr.split(/(<[^>]+>)/g).map(part => {
			if (part.startsWith('<') || part === '') return part;

			// 元の文字列(part)と正規化後文字列(normPart)のインデックス対応表を構築
			let normPart = '';
			const indexMap = []; // indexMap[normIndex] = origIndex
			let origIdx = 0;

			// サロゲートペアや結合濁点も考慮して1文字ずつ走査
			for (const ch of part) {
				const normCh = strconv(ch);
				for (let k = 0; k < normCh.length; k++) {
					indexMap.push(origIdx);
				}
				normPart += normCh;
				origIdx += ch.length;
			}
			indexMap.push(part.length); // 終端インデックス

			let result = '';
			let lastOrigIdx = 0;
			regex.lastIndex = 0;
			let match;

			while ((match = regex.exec(normPart)) !== null) {
				if (match[0].length === 0) {
					regex.lastIndex++;
					continue;
				}
				const origStart = indexMap[match.index];
				const origEnd = indexMap[match.index + match[0].length];

				if (origStart !== undefined && origEnd !== undefined && origStart >= lastOrigIdx) {
					result += part.slice(lastOrigIdx, origStart)
						+ `<mark class="detail-highlight">${part.slice(origStart, origEnd)}</mark>`;
					lastOrigIdx = origEnd;
				}
			}
			return result + part.slice(lastOrigIdx);
		}).join('');
	}

	_escapeAttr(str) {
		return str
			.replace(/&/g, '&amp;')
			.replace(/"/g, '&quot;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;');
	}
}
