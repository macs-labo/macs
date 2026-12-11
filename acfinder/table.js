/* カラム名マッピング */
// カラム名マッピング用のグローバル変数
let columnMappings = {
	// デフォルトのマッピング定義
	"bango": "登録番号",
	"meisho": "農薬名称",
	"yoto": "用途",
	"zaikei": "剤型",
	"torokubi": "登録日",
	"kigen": "登録有効期限",
	"koka": "効果",
	"sakumotsu": "作物名",
	"byochu": "病害虫雑草名",
	"mokuteki": "使用目的",
	"shurui": "農薬の種類",
	"tsusho": "農薬通称",
	"jiki": "使用時期",
	"baisu": "希釈倍数/使用量", //2025.10.06 修正
	"ekiryo": "使用液量",
	"hoho": "使用方法",
	"basho": "適用場所",
	"jikan": "使用時間",
	"ondo": "温度",
	"dojo": "土壌",
	"chitai": "適用地帯",
	"tekiyaku": "適用薬剤",
	"kongo": "混合数",
	"kaisu": "使用回数",
	"seibun1": "成分1",
	"seibun2": "成分2",
	"seibun3": "成分3",
	"seibun4": "成分4",
	"seibun5": "成分5",
	"keito1": "系統1",
	"keito2": "系統2",
	"keito3": "系統3",
	"keito4": "系統4",
	"keito5": "系統5",
	"kaisu1": "回数1",
	"kaisu2": "回数2",
	"kaisu3": "回数3",
	"kaisu4": "回数4",
	"kaisu5": "回数5",
	"mid1": "RAC1",
	"mid2": "RAC2",
	"mid3": "RAC3",
	"mid4": "RAC4",
	"mid5": "RAC5",
	// ここから
	"yuko1" : "有効成分1",
	"yuko2" : "有効成分2",
	"yuko3" : "有効成分3",
	"yuko4" : "有効成分4",
	"yuko5" : "有効成分5",
	"rem1": "RAC備考1",
	"rem2": "RAC備考2",
	"rem3": "RAC備考3",
	"rem4": "RAC備考4",
	"rem5": "RAC備考5",
	"risk1": "FRAC耐性リスク1",
	"risk2": "FRAC耐性リスク2",
	"risk3": "FRAC耐性リスク3",
	"risk4": "FRAC耐性リスク4",
	"risk5": "FRAC耐性リスク5",
	// ここまで 2025.10.10 追加
	"ippanmei": "一般名",
	"seibun": "有効成分",
	"iso": "ISO物質名",
	"keito": "系統名",
	"mid": "RACコード",
	"rackeito": "RAC系統名",
	"sayoten": "作用点",
	"sayokiko": "作用機構",
	"fgroup": "RAC備考",
	"risk": "耐性リスク",
	"shoryaku": "成分(省略型)",
	"kanryaku": "成分(簡略型)",
	"seizaidokusei": "製剤毒性",
	"seizaiyoto": "製剤用途",
	"seizaikoka": "製剤効果",
	"seizaiojas": "製剤有機JAS",
	"nodo": "濃度",
	"seibunEikyo": "水産影響評価",
	"dokusei": "毒性",
	"ojas": "有機JAS",
	"hatsutoroku": "初登録日",
	"jogai": "毒劇除外",
	"biko": "備考",
	"ryakusho": "申請者名",
	"toroku": "登録有無",
	"chuijiko": "農薬使用時、容器洗浄液、空容器等に係る注意事項",
	"shukakubui": "収穫部位",
	"betsumei": "別名",
	"ruby": "よみがな",
	"kamei": "科名",
	"gunmei": "群横断作物名",
	"shozoku": "所属作物群名",
	"nozoku": "除外作物名",
	"fukumu": "包含作物名",

	// 必要に応じて追加のマッピングをここに定義
};

const defPaginHeight = 44 + 1; // ページネーションの高さ
const rowHeight = 24; // 1行の高さ
const headerHeight = 25; // ヘッダーの高さ
let scrollbarWidth = 0;
let overlayScrollbarWidth = 0;

// カラム名を日本語に変換する関数
function translateColumnName(originalName) {
	// マッピングが存在する場合はそれを返す、なければ元のカラム名をそのまま返す
	originalName = originalName.replace(/^int_/i, '');
	return columnMappings[originalName] || originalName;
}

// スクロールバーの太さ取得
function getScrollbarWidth() {
	// 一時的な要素を作成
	const outer = document.createElement('div');
	// スクロールバーを表示させるためのスタイル設定
	outer.style.visibility = 'hidden'; // ユーザーに見えないように
	outer.style.overflow = 'scroll'; // スクロールバーを表示させる
	outer.style.width = '100px'; // 任意の固定幅を設定
	outer.style.height = '100px'; // 任意の固定高さを設定
	outer.style.scrollbarWidth = 'thin'; // スクロールバーの太さを設定可能な場合は thin に固定
	outer.style.position = 'absolute'; // レイアウトへの影響を最小限に
	document.body.appendChild(outer);

	// 非オーバーレイスクロールバーの幅
	const scrollbarOffset = outer.offsetWidth - outer.clientWidth;
	document.body.removeChild(outer);
	if (scrollbarOffset > 2) {
		scrollbarWidth = scrollbarOffset;
	} else {
		overlayScrollbarWidth =  CSS.supports('-moz-appearance', 'none') ? 12 : 16;
	}
}

const CROSS_FILTER_HISTORY_KEY = 'crossFilterHistory';
const CROSS_FILTER_HISTORY_MAX = 30;

function getCrossFilterHistory() {
	try {
		const raw = localStorage.getItem(CROSS_FILTER_HISTORY_KEY);
		const list = raw ? JSON.parse(raw) : [];
		return Array.isArray(list) ? list : [];
	} catch (e) {
		return [];
	}
}

function saveCrossFilterHistory(term) {
	const trimmed = term.trim();
	if (!trimmed) return;
	let list = getCrossFilterHistory().filter(item => item !== trimmed);
	list.unshift(trimmed);
	if (list.length > CROSS_FILTER_HISTORY_MAX) {
		list = list.slice(0, CROSS_FILTER_HISTORY_MAX);
	}
	try {
		localStorage.setItem(CROSS_FILTER_HISTORY_KEY, JSON.stringify(list));
	} catch (e) {
		// localStorage 容量制限等は無視
	}
}

function removeCrossFilterHistoryItem(term) {
	const list = getCrossFilterHistory().filter(item => item !== term);
	try {
		localStorage.setItem(CROSS_FILTER_HISTORY_KEY, JSON.stringify(list));
	} catch (e) {
	}
}

/**
 * sql-wasmの検索結果から、全行がNULLの列を検出し、そのヘッダーと値を削除します。
 * * sql-wasmの結果形式: [{ columns: string[], values: Array<Array<any>> }]
 * * @param {Array<{columns: string[], values: Array<Array<any>>}>} sqlResults 検索結果の配列
 * @returns {Array<{columns: string[], values: Array<Array<any>>}>} クリーンアップされた検索結果
 */
function cleanSqlResult(result) {
	if (!result || !result.columns || result.columns.length === 0) return result;

	const originalColumns = result.columns;
	const originalValues = result.values;

	if (!originalColumns || originalColumns.length === 0) {
		return result; // 列がない場合はそのまま返す
	}

	const numColumns = originalColumns.length;
	const numRows = originalValues.length;

	// 1. 各列が全てNULLかどうかを判定するための配列を初期化
	// initiallyAssumeNulls[i]がtrueなら、その列は今のところ全てNULLと見なす
	const initiallyAssumeNulls = new Array(numColumns).fill(true);

	// 2. 全行を走査し、NULLではない値があればその列のフラグをfalseにする
	for (let i = 0; i < numRows; i++) {
		for (let j = 0; j < numColumns; j++) {
			// 値が null または undefined または空文字列でない場合 (0 は NULLではない)
			if (originalValues[i][j] !== null && originalValues[i][j] !== undefined && originalValues[i][j] !== '') {
				initiallyAssumeNulls[j] = false;
			}
		}
	}

	// 3. 保持する列のインデックス、新しいヘッダー、新しい値の配列を作成
	const indicesToKeep = [];
	const newColumns = [];
	
	// 保持する列のインデックスと新しいヘッダーを決定
	for (let j = 0; j < numColumns; j++) {
		if (!initiallyAssumeNulls[j]) {
			indicesToKeep.push(j);
			newColumns.push(originalColumns[j]);
		}
	}

	// 4. 値の配列（行）をフィルタリング
	const newValues = originalValues.map(row => {
		return indicesToKeep.map(index => row[index]);
	});
	
	// 5. クリーンアップされた結果を返却
	return {
		columns: newColumns,
		values: newValues
	};
}

/* Handsontable による結果テーブル表示 */
function outputTable(selector, result, option = {}) {
	const { caption = '', query = '', searchTime = false, hidePaginationU20 = true, hideFooterU20 = true } = option || {};

	var nores = false;
	if (!result.length) {
		if (!query.match(/^select/i)) return null;
		nores = true;
		result = [{
			columns: ['result', 'query'],
			values: [['結果なし', query]],
		}];
	}

	//let resultContainer = document.getElementById("result");
	if (!selector) selector = '#result';
	let resultContainer = document.querySelector(selector);
	if (resultContainer === null) {
		alert('指定されたセレクタが見つかりません。');
		return;
	}

	// テーブルラッパーを作成
	let tableWrapper = document.createElement("div");
	tableWrapper.className = "table-wrapper";
	resultContainer.appendChild(tableWrapper);

	// テーブルヘッダ作成
	let tableHeader = document.createElement("div");
	tableHeader.classList.add('table_header');
	tableHeader.style.display = 'none';
	if (caption !== '') {
		let tableCaption = document.createElement("h4");
		tableCaption.innerHTML = caption;
		tableHeader.appendChild(tableCaption);
		tableHeader.style.display = 'block';
	}
	tableWrapper.appendChild(tableHeader);

	const rowsTableWindow = localStorage.getItem('rowsTableWindow') || '20';
	let currentRowsWindow = parseInt(rowsTableWindow, 10);
	const defTableHeight = rowHeight * currentRowsWindow + headerHeight + defPaginHeight; // rowsTableWindow 行分の高さとページネーションの合計

	// Table 用のコンテナを作成
	let tableContainer = document.createElement("div");
	//tableContainer.id = `table-container-${index}`;
	tableContainer.classList.add('table_container');
	tableContainer.style.height = defTableHeight;
	tableContainer.style.width = 'auto';
	tableWrapper.appendChild(tableContainer);

	// Footer 用のコンテナを作成
	const footer = document.createElement('div');
	footer.classList.add('table_footer');

	// エクスポートボタン
	const buttons = [
		{ name: 'copy', src: 'icons.svg#clipboard-copy', title: 'クリップボードにコピー' },
		{ name: 'csv', src: 'icons.svg#file-csv', title: 'CSV 形式で保存' },
		{ name: 'xls', src: 'icons.svg#file-xls', title: 'Excel 形式で保存' },
		{ name: 'html', src: 'icons.svg#printer', title: '印刷プレビューを開く'}
	];

	const rowsOption = [
		{ value: '15', text: '表示枠:15行' },
		{ value: '20', text: '表示枠:20行', selected: true },
		{ value: '25', text: '表示枠:25行' },
		{ value: '30', text: '表示枠:30行' },
		{ value: '35', text: '表示枠:35行' },
		{ value: '40', text: '表示枠:40行' },
	];

	footer.innerHTML += `
		<span data-action="filter-clear">
			<svg class="icon"><title>フィルター一括解除</title><use xlink:href="icons.svg#filter-x"></use></svg>
		</span>
		<span data-action="show-all-columns">
			<svg class="icon"><title>非表示列一括再表示</title><use xlink:href="icons.svg#table-export"></use></svg>
		</span>
		<span class="separator">|</span>
		<span class="footer_export">
			${buttons.map(button => `
				<svg class="icon" data-export="${button.name}">
					<title>${button.title}</title>
					<use xlink:href="${button.src}"></use>
				</svg>
			`).join('')}
		</span>
		<span class="footer_win_size">
			<select>
				${rowsOption.map(optionData => `
					<option value="${optionData.value}"${optionData.disabled ? ' disabled' : ''}${optionData.selected ? ' selected' : ''}>${optionData.text}</option>
				`).join('')}
			</select>
		</span>
		<span class="footer_filter" style="display: none;">
			<form class="inputbar cross-filter-form" onsubmit="return false" style="position: relative;">
				<input type="text" name="crossFilterInput" placeholder="全列横断絞込(スペース区切AND)" autocomplete="off" />
				<button type="button" name="crossFilterButton">絞込</button>
				<ul class="cross-filter-history hidden"></ul>
			</form>
		</span>
		<span class="footer_text"></span>
	`;

	const filterClear = footer.querySelector('[data-action="filter-clear"]');
	const showAllColumnsButton = footer.querySelector('[data-action="show-all-columns"]');
	const rowsSelect = footer.querySelector('select');
	const footerFilter = footer.querySelector('.footer_filter');
	const crossFilterInput = footer.querySelector('input[name="crossFilterInput"]');
	const crossFilterButton = footer.querySelector('button[name="crossFilterButton"]');
	const crossFilterHistoryList = footer.querySelector('.cross-filter-history');
	const footerText = footer.querySelector('.footer_text');
	const exportButtons = {};
	buttons.forEach(button => {
		exportButtons[button.name] = footer.querySelector(`svg[data-export="${button.name}"]`);
	});

	rowsSelect.value = rowsTableWindow; // 初期値を rowsTableWindow に設定

	tableWrapper.appendChild(footer);

 	let madeTime = -performance.now();
	const defPageSize = 1000;

	var tableData = cleanSqlResult(result[0]);
	const SEARCH_COL_KEY = 'int_search';
	
	// 列定義を作成（データマッピング用＆ヘッダーアラインメント、先頭に検索用隠し列 int_search を追加）
	const columns = [
		{ data: SEARCH_COL_KEY, headerClassName: 'htLeft' },
		...tableData.columns.map(col => {
			const columnDefinition = {
				data: col,
				headerClassName: 'htLeft'
			};
			// 'int_' で始まるカラムには 'type: 'numeric'' を追加
			if (col.startsWith('int_')) {
				columnDefinition.type = 'numeric';
			}
			return columnDefinition;
		})
	];

	// カラム名の日本語変換（先頭に検索用ヘッダーを追加）
	const columnNames = ['_search', ...tableData.columns.map(translateColumnName)];

	// 行データを取得（全カラム結合＆正規化済みの検索用文字列を int_search に格納）
	const data = tableData.values.map(row => {
		const obj = {};
		const searchParts = [];
		tableData.columns.forEach((colName, i) => {
			const val = row[i];
			obj[colName] = val;
			if (val !== null && val !== undefined && val !== '') {
				searchParts.push(String(val));
			}
		});
		// chem.js と同様に strconv で事前正規化しておくことで高速化
		const joined = searchParts.join('\t');
		obj[SEARCH_COL_KEY] = typeof strconv === 'function' ? strconv(joined) : joined.toLowerCase();
		return obj;
	});

	// ドロップダウンメニュー項目の定義
	const dropdownMenuItems = [
		'filter_by_condition',
		'filter_by_condition2',
		'filter_operators',
		'filter_by_value',
		'filter_action_bar',
	];

	// コンテキストメニュー項目の定義
	const contextMenuItems = {
		items: {
			'filter_by_cell_value': {
				name: 'このセルの値で絞り込み',
				hidden: function () {
					// 複数セル選択時は非表示
					if (!this.getSelectedRange() || this.getSelectedRange().length > 1) {
						return true;
					}
					const sel = this.getSelectedRange()[0];
					return sel.from.row !== sel.to.row || sel.from.col !== sel.to.col;
				},
				callback: function (key, selection, event) {
					const sel = selection[0];
					const row = sel.start.row;
					const col = sel.start.col;

					const value = this.getDataAtCell(row, col);
					if (value === null || value === undefined || value === '') {
						return;
					}

					const filtersPlugin = this.getPlugin('filters');
					const visualColIndex = col;

					// いったんこの列の条件をクリアしてから「等しい」で再設定
					filtersPlugin.removeConditions(visualColIndex);
					filtersPlugin.addCondition(visualColIndex, 'eq', [value]);
					filtersPlugin.filter(); // フィルタ実行

					// 既存の後処理と同じことをしておくとレイアウトが崩れにくい
					hideEmptyColumns(this);
					resetContainerWidth(this);
					updatePagination(this);
					updateRowsSelect(this);
					updateContainerRect(this);
					updatePageSize(this);
				}
			},
			'search_in_yakuzai_tab': {
				name: '薬剤タブで検索',
				hidden: function() {
					// 選択範囲がない、または複数セルが選択されている場合は非表示
					if (!this.getSelectedRange() || this.getSelectedRange().length > 1) {
						return true;
					}
					const selected = this.getSelectedRange()[0];
					const col = selected.from.col;
					const colName = this.getSettings().columns[col].data;
					const allowedColumns = [
						'bango', 'meisho', 'tsusho', 'ryakusho', 'shurui', 'ippanmei', 'seibun',
						'iso', 'keito', 'mid', 'rackeito', 'sayoten', 'sayokiko', 'fgroup',
						'seibun1', 'seibun2', 'seibun3', 'seibun4', 'seibun5',
						'keito1', 'keito2', 'keito3', 'keito4', 'keito5', 'mid1', 'mid2', 'mid3', 'mid4', 'mid5',
						'yuko1', 'yuko2', 'yuko3', 'yuko4', 'yuko5', 'rem1', 'rem2', 'rem3', 'rem4', 'rem5'
					];
					return !allowedColumns.includes(colName);
				},
				callback: function(key, selection, event) {
					const sel = selection[0];
					const row = sel.start.row;
					const col = sel.start.col;
					const cellValue = this.getDataAtCell(row, col);
					if (cellValue) {
						const url = `chem.html?keyword=${encodeURIComponent(cellValue)}`;
						window.open(url, '_blank');
					}
				}
			},
			'search_in_google': {
				name: 'Google で検索',
				hidden: function() {
					// 選択範囲がない、または複数セルが選択されている場合は非表示
					if (!this.getSelectedRange() || this.getSelectedRange().length > 1) {
						return true;
					}
					const selected = this.getSelectedRange()[0];
					const col = selected.from.col;
					const colName = this.getSettings().columns[col].data;
					const allowedColumns = [
						'sakumotsu','byochu','mokuteki','meisho', 'tsusho', 'ryakusho', 'shurui', 'ippanmei', 'seibun',
						'iso', 'keito', 'mid', 'rackeito', 'sayoten', 'sayokiko', 'fgroup',
						'seibun1', 'seibun2', 'seibun3', 'seibun4', 'seibun5',
						'keito1', 'keito2', 'keito3', 'keito4', 'keito5', 'mid1', 'mid2', 'mid3', 'mid4', 'mid5',
						'yuko1', 'yuko2', 'yuko3', 'yuko4', 'yuko5', 'rem1', 'rem2', 'rem3', 'rem4', 'rem5'
					];
					return !allowedColumns.includes(colName);
				},
				callback: function(key, selection, event) {
					const sel = selection[0];
					const row = sel.start.row;
					const col = sel.start.col;
					let cellValue = this.getDataAtCell(row, col);

					if (cellValue) {
						const colName = this.getSettings().columns[col].data;
						
						// 特定のカラムが選択された時に、別のカラムの値を追加するマッピング
						const contextMap = {
							'byochu': 'sakumotsu'
							// 他のルールもここに追加できます
							// 'column_A': 'column_B'
						};

						if (contextMap[colName]) {
							const contextColName = contextMap[colName];
							const columns = this.getSettings().columns;
							const contextColIndex = columns.findIndex(c => c.data === contextColName);

							if (contextColIndex > -1) {
								const contextValue = this.getDataAtCell(row, contextColIndex);
								if (contextValue) {
									cellValue = `${contextValue} ${cellValue}`;
								}
							}
						}

						const url = `https://google.com/search?q=${encodeURIComponent(cellValue)}`;
						window.open(url, '_blank');
					}
				}
			},
						'show_row_data': {
				name: '行データを表示',
				callback: function(key, selection, event) {
					const sel = selection[0];
					const row = sel.start.row;
					const physicalRow = this.toPhysicalRow(row);
					const rowData = this.getSourceDataAtRow(physicalRow);
					const columns = this.getSettings().columns;
					const headers = this.getColHeader();
					showRowDataDialog(rowData, columns, headers);
				}
			},
			'---------': { name: '---------' },
			'copy': {},
			'---------2': { name: '---------' },
			'freeze_column': {},
			'unfreeze_column': {},
			'---------3': { name: '---------' },
			'hidden_columns_hide': {},
			'hidden_columns_show': {},
		}
	};

	// テーマ設定
	const theme = 'ht-theme-classic' + (getCurrentTheme() === 'dark' ? '-dark' : '');
	// 最大カラム幅
	const maxColChars = parseInt(localStorage.getItem('maxColChars') || '50', 10);
	const maxColWidth = maxColChars * 13 + 13;

	let currentHideColumns = [];

	// Handsontable テーブルの初期化
	const table = new Handsontable(tableContainer, {
		themeName: theme,
		colHeaders: columnNames,
		data: data,
		columns: columns,
		language: 'ja-JP', // 日本語を指定
		readOnly: true,
		manualColumnMove: true, // 列移動プラグインを有効化
		manualColumnResize: true, // 列幅変更を有効化
		manualColumnFreeze: true, // 列固定を有効化
		columnSorting: true, // 列ソートを有効化
		filters: true, // フィルタープラグインを有効化
		dropdownMenu: dropdownMenuItems, // 必要なドロップダウンメニュー（フィルター含む）のみ設定
		contextMenu: contextMenuItems, // 必要なコンテキストメニューのみ設定
		//hiddenColumns: { columns: [0], indicators: false }, // 0列目(int_search)を常に非表示
		//hiddenColumns: { columns: [0] }, // 0列目(int_search)を常に非表示
		
		// 行データダイアログ表示（ダブルクリック）
		afterOnCellMouseDown: function(event, coords, TD) {
			if (event.detail === 2 && coords.row >= 0) {
				const physicalRow = this.toPhysicalRow(coords.row);
				const rowData = this.getSourceDataAtRow(physicalRow);
				const columns = this.getSettings().columns;
				const headers = this.getColHeader();
				showRowDataDialog(rowData, columns, headers);
			}
		},
		
		// 行データダイアログ表示（Ctrl + Enter）
		beforeKeyDown: function(event) {
			if (event.ctrlKey && event.key === 'Enter') {
				const selected = this.getSelectedLast();
				if (selected) {
					const row = selected[0];
					if (row >= 0) {
						const physicalRow = this.toPhysicalRow(row);
						const rowData = this.getSourceDataAtRow(physicalRow);
						const columns = this.getSettings().columns;
						const headers = this.getColHeader();
						showRowDataDialog(rowData, columns, headers);
						event.stopImmediatePropagation();
						event.preventDefault();
					}
				}
			}
		},
		//loading: true, // ローディングプラグインを有効化
		//stretchH: 'all', // ブラウザ幅未満のテーブルの場合全部のカラムを引き伸ばし
		autoColumnSize: { syncLimit: 1000, useHeades: true, samplingRatio: 500 },
		//autoColumnSize: { syncLimit: 1000, useHeades: false, samplingRatio: 1000, allowSampleDuplicates: true },
		autoWrapCol: false,
		autoWrapRow: false,
		width: '100%',
		height: defTableHeight,
		pagination: {
			pageSize: defPageSize,
			pageSizeList: [],
			initialPage: 1,
			showPageSize: true,
			showCounter: true,
			showNavigation: true,
			//uiContainer: footer,
		},
		modifyColWidth: function(width, col) {
			// 最大列幅を設定(1カラムテーブルなら 100%、テーブル全幅がラッパー幅以下なら最大列幅非設定)
			//const wtHiderWidth = parseFloat(tableContainer.querySelector('.wtHider').style.width); // wtHider.style.width が一定しない
			const wrapperWidth = tableWrapper.getBoundingClientRect().width;
			return this.countCols() === 2 ? wrapperWidth : maxColChars === 0 ? width : width > maxColWidth ? maxColWidth : width;
		},
		afterInit: function() {
			this.updateSettings({ hiddenColumns: { indicators: true } });
			hideEmptyColumns(this);
			resetContainerWidth(this);
			updatePagination(this);
			updateRowsSelect(this);
			updateContainerRect(this);
			updatePageSize(this);
			updateFooter(this);
		},
		afterFilter: function() {
			hideEmptyColumns(this);
			resetContainerWidth(this);
			updatePagination(this);
			updateRowsSelect(this);
			updateContainerRect(this);
			updatePageSize(this);
		},
		afterPageSizeChange: function() {
			updatePageSize(this);
		},
		afterHideColumns: function(currentHideConfig, destinationHideConfig, actionPossible, stateChanged) {
			if (stateChanged) {
				currentHideColumns = destinationHideConfig;
				resetContainerWidth(this);
				updateContainerRect(this);
			}
		},
		afterRender: function() {
		},
		afterScroll: function() {
		},
		afterDropdownMenuShow: function(dropdownMenu) {
			adjustDropdownPos(dropdownMenu);
		},
		licenseKey: 'non-commercial-and-evaluation',
	});

	function hideEmptyColumns(hot) {
		const hiddenColumnsPlugin = hot.getPlugin('hiddenColumns');
		const numCols = hot.countCols(); // 全カラム数
		const numRows = hot.countRows(); // フィルター後の表示行数

		for (let col = 0; col < numCols; col++) {
			const physCol = hot.toPhysicalColumn(col);
			// 検索用隠し列(物理インデックス0)は常に非表示を維持
			if (physCol === 0) {
				hiddenColumnsPlugin.hideColumn(col);
				continue;
			}
			let hasData = false;
			for (let row = 0; row < numRows; row++) {
				const cellValue = hot.getDataAtCell(row, col); // フィルター後の表示データ
				if (cellValue !== null && cellValue !== undefined && cellValue !== '') {
					hasData = true;
					break;
				}
			}
			if (!hasData) {
				hiddenColumnsPlugin.hideColumn(col); // 空カラムを非表示
			} else {
				hiddenColumnsPlugin.showColumn(col); // データがある場合は表示
			}
		}
		hot.render(); // テーブルを再描画
	}

	function showAllColumns() {
		// 検索用隠し列(物理インデックス0)は除外して再表示
		const colsToShow = currentHideColumns.filter(col => col !== 0);
		if (colsToShow.length === 0) return;
		const hiddenColumnsPlugin = table.getPlugin('hiddenColumns');
		hiddenColumnsPlugin.showColumns(colsToShow); // 全非表示カラムを再表示
		resetContainerWidth(table);
		updateContainerRect(table);
		table.render();
	}

	function adjustDropdownPos(dropdownMenu) {
		//const tableContainer = this.rootElement.closest('.table_container');
		if (tableContainer) {
			// コンテナの高さとビューポート高のいずれか小さい方を上限とする
			const maxMenuHeight = Math.min(tableContainer.clientHeight, window.innerHeight);
			const menuContainer = dropdownMenu.menu.container;
			
			if (menuContainer) {
				// 1. 一旦スタイルをリセットして、中身に応じた自然な高さを取得できるようにする
				menuContainer.style.height = '';
				const multipleSelect = menuContainer.querySelector('.htUIMultipleSelectHot');
				if (multipleSelect) {
					multipleSelect.style.height = '';
					multipleSelect.style.maxHeight = '';
				}

				// 2. 枠（リスト以外）の高さを計算
				const renderedMenuHeight = menuContainer.offsetHeight;

				if (multipleSelect) {
					const renderedListHeight = multipleSelect.offsetHeight;
					const frameHeight = renderedMenuHeight - renderedListHeight;

					// 3. リストの本来の高さを取得 (scrollHeight)
					const listContentHeight = multipleSelect.querySelector('.wtHider')?.scrollHeight || multipleSelect.scrollHeight;
					
					// 4. CSSから min-height, max-height を取得
					const style = window.getComputedStyle(multipleSelect);
					const minListHeight = parseFloat(style.minHeight) || 0;
					const maxListHeight = style.maxHeight === 'none' ? Number.MAX_SAFE_INTEGER : parseFloat(style.maxHeight);

					// 5. リストの高さの目標値を決定
					let targetListHeight = listContentHeight;

					// CSS の max-height で制限
					if (targetListHeight > maxListHeight) targetListHeight = maxListHeight;

					// コンテナの高さによる制限
					const availableListHeight = maxMenuHeight - frameHeight;
					if (targetListHeight > availableListHeight) targetListHeight = availableListHeight;

					// CSS の min-height で制限 (最優先)
					if (targetListHeight < minListHeight) targetListHeight = minListHeight;

					// 6. メニュー全体の高さを計算
					const targetMenuHeight = frameHeight + targetListHeight;

					// 7. 高さを固定値で設定
					multipleSelect.style.setProperty('height', targetListHeight + 'px', 'important');
					menuContainer.style.setProperty('height', targetMenuHeight + 'px', 'important');

				} else {
					// リストがない場合（ソートメニューなど）
					if (renderedMenuHeight > maxMenuHeight) {
						menuContainer.style.setProperty('height', maxMenuHeight + 'px', 'important');
					} else {
						// 影の表示崩れを防ぐため、現在の高さを固定値として設定
						menuContainer.style.setProperty('height', renderedMenuHeight + 'px', 'important');
					}
				}
			}
			// === 縦位置調整：メニューが画面下端を越える場合は上へずらす ===
			requestAnimationFrame(() => {
				const menuHeight = menuContainer.offsetHeight;
				if (menuHeight > 0) {
					const menuRect = menuContainer.getBoundingClientRect();
					const viewportH = window.innerHeight;
					const overflowBottom = menuRect.bottom - viewportH;
					if (overflowBottom > 0) {
						const currentTop = parseFloat(menuContainer.style.top) || menuRect.top;
						const newTop = currentTop - overflowBottom;
						const clampedTop = Math.max(newTop, 0);
						menuContainer.style.setProperty('top', clampedTop + 'px', 'important');
					}
				}
			});
		}
	}

	function updatePagination(hot) {
		const rows = hot.countSourceRows();
		const showPagination = rows > currentRowsWindow || !hidePaginationU20;
		if (footerFilter) {
			footerFilter.style.display = showPagination ? '' : 'none';
		}
		if (!showPagination) {
			hot.updateSettings({ pagination: false });
		} else {
			let pageSizeList = [rows];
			if (rows > 10000) pageSizeList.unshift(10000);
			if (rows > 5000) pageSizeList.unshift(5000);
			if (rows > defPageSize) pageSizeList.unshift(defPageSize);
			hot.updateSettings({
				pagination: {
					pageSize: defPageSize,
					pageSizeList: pageSizeList,
					initialPage: 1,
					showPageSize: true,
					showCounter: true,
					showNavigation: true,
				}
			});
		}
	}

	function updatePageSize(hot) {
		if (hot.getSettings().pagination === false) return;
		const rows = hot.countRows();
		const pageSizeSel = tableContainer.querySelector('select[name="pageSize"]');
		const pageSize = parseInt(pageSizeSel.value, 10);
		//console.log(pageSize);
		if (rows > pageSize) {
			pageSizeSel.classList.add('pageSizeOver');
		} else {
			pageSizeSel.classList.remove('pageSizeOver');
		}
	}

	// Filter 時にテーブルコンテナの幅をリセット
	function resetContainerWidth(hot) {
		const htGrid = tableContainer.querySelector('.ht-grid');
		const gridWidth = htGrid.getBoundingClientRect().width;
		hot.updateSettings({ width: gridWidth });
	}

	// テーブルの横幅がビューポートより小さい場合、垂直スクロールバーをテーブルの右端に寄せる
	// 結果が currentRowsWindow 行未満の場合、pagination をテーブル直下に寄せる
	function updateContainerRect(hot) {
		const pagination = hot.getSettings().pagination !== false;
		const wtHolder = tableContainer.querySelector('.wtHolder').style;
		const wtHider = tableContainer.querySelector('.wtHider').style;
		const wtHolderWidth = parseFloat(wtHolder.width);
		const wtHiderWidth = parseFloat(wtHider.width);
		const tableWidth = (wtHiderWidth < wtHolderWidth) ? wtHiderWidth : wtHolderWidth;
		const wtHolderHeight = parseFloat(wtHolder.height);
		const wtHiderHeight = parseFloat(wtHider.height);
		const sbarWidth = wtHiderHeight > wtHolderHeight ? scrollbarWidth : 0; // 垂直スクロールバーがある場合はスクロールバーの幅を設定
		let options = {};
		if (sbarWidth > 0 && pagination && (tableWidth + sbarWidth < wtHolderWidth)) {
			options['width'] = tableWidth + sbarWidth; // ビューポートより幅が狭いテーブルは、テーブル右わきにスクロールバーが出るようテーブル幅を設定
		}
		const paginationHeight = pagination ? defPaginHeight : 0;
		let rows = hot.countRows();
		rows = rows < currentRowsWindow ? rows : currentRowsWindow;
		const logicalHeight = rows * rowHeight + headerHeight;
		const tableHeight = (wtHiderHeight < wtHolderHeight) ? wtHiderHeight : (wtHolderHeight > logicalHeight) ? wtHolderHeight : logicalHeight;
		const sbarHeight = wtHiderWidth > wtHolderWidth ? scrollbarWidth : 0; // 水平スクロールバーがある場合はスクロールバーの高さを設定
		options['height'] = tableHeight + paginationHeight + sbarHeight // ページネーション、水平スクロールバーの高さをテーブル高に加算
		hot.updateSettings(options);
	}

	function updateFooter(hot) {
		if (hideFooterU20 && hot.countRows() <= currentRowsWindow) footer.style.display = 'none'; // 一応、フッタなしでも書き換えるべきところは書き換える
		madeTime += performance.now();
		if (nores) {
			if (searchTime !== false) footerText.innerHTML = `<span class="no-border">検索:${(searchTime / 1000).toFixed(6)}秒</span>`;
		} else {
			if (searchTime !== false) footerText.innerHTML = `<span>検索:${(searchTime / 1000).toFixed(6)}秒</span><span>表示:${(madeTime / 1000).toFixed(6)}秒</span>`
			if (query !== '') footerText.innerHTML += `<span class="no-border">${query}</span>`;
		}
	}

	// rowsSelect 及びその option 無効化
	function updateRowsSelect(hot) {
		const pagination = hot.getSettings().pagination;
		if (pagination === false) { // ページネーションが無効なら表示枠選択も無効
			rowsSelect.style.display = 'none';
			return;
		}

		const countRows = hot.countRows(); // フィルター後行数

		// currentRowsWindow 行以下は select そのものを無効化
		rowsSelect.disabled = countRows <= currentRowsWindow;

		/* currentRows にあわせて option を個別に disabled */
		const options = rowsSelect.options;
		let newSelectedIndex = -1;
		let currentSelectedValue = rowsSelect.value;
		//console.log(currentSelectedValue);
		let maxEnabledValue = -1;
	
		for (let i = 0; i < options.length; i++) {
			const option = options[i];
			const optionValue = parseInt(option.value, 10);
	
			// オプションの値が現在の行数より大きい場合は無効化
			option.disabled = optionValue > countRows;
	
			// 有効なオプションの中で最大の値を追跡
			if (!option.disabled) {
				maxEnabledValue = Math.max(maxEnabledValue, optionValue);
			}
	
			// 現在選択されている値が有効な値かをチェック
			if (optionValue === parseInt(currentSelectedValue, 10)) {
				newSelectedIndex = i;
			}
		}
	
		/* selected の行数が currentRows より大きい場合は、内輪の最大値を selected */
		let valueChanged = false;
		if (parseInt(currentSelectedValue, 10) > countRows) {
			if (maxEnabledValue !== -1) {
				rowsSelect.value = maxEnabledValue;
				valueChanged = true;
			}
		} else {
			rowsSelect.selectedIndex = newSelectedIndex;
		}

		// change イベントを手動で発火
		if (valueChanged) {
			const event = new Event('change');
			rowsSelect.dispatchEvent(event);
		}
	}

	// rowsSelect 変更処理
	rowsSelect.addEventListener('change', function(event) {
		const rows = parseInt(event.target.value, 10); // 選択された値を取得
		currentRowsWindow = rows;
		const height = rows * rowHeight + headerHeight + defPaginHeight; // 行数に基づいて高さを計算
		table.updateSettings({ height: height });
		updateContainerRect(table);
		//tableContainer.style.height = height;
	});

	// caption に YYYYMMDD-hhmmss にフォーマットした現在時刻を付加したファイル名を作成
	function makeFileName() {
		let format = { year: 'numeric', month: '2-digit', day: '2-digit' };
		let caption = option.caption || '';
		if (!caption) {
			format = {...format, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }
			caption = 'export'
		}
		const now = new Date();
		const formattedDate = now.toLocaleString('ja-JP', format).replace(/[\/:]/g, '').replace(' ', '-');
		return caption + '_' + formattedDate;
	}

	function dispStatus(msg, autoClose = 0) {
		return new Promise(resolve => {
			// ブラウザに制御を返すために setTimeout を使用
			// 描画を保証するために requestAnimationFrame を使用
			requestAnimationFrame(() => {
				footerText.innerHTML = msg;
				requestAnimationFrame(() => {
					if (autoClose) {
						setTimeout(() => {
							footerText.innerHTML = '';
							resolve();
						}, autoClose);
					} else {
						resolve();
					}
				});
			});
		});
	}

	function isEmpty() {
		const result = table.countRows() === 0;
		if (result) dispStatus('エクスポートするデータがありません。', 3000);
		return result;
	}

	// 可視（非表示でない）列のヘッダー、データ、幅を取得する関数
	function getVisibleData() {
		const hcp = table.getPlugin('hiddenColumns');
		const colCount = table.countCols();
		const visibleIndices = [];
		for (let i = 0; i < colCount; i++) {
			const physCol = table.toPhysicalColumn(i);
			if (physCol !== 0 && !hcp.isHidden(physCol)) {
				visibleIndices.push(i);
			}
		}
		return {
			headers: visibleIndices.map(i => table.getColHeader(i)),
			data: table.getData().map(row => visibleIndices.map(i => row[i])),
			widths: visibleIndices.map(i => table.getColWidth(i))
		};
	}

	// CSV/TSV 変換関数
	function convertCsv(format, title, headers, data) {
		const delimiter = format === 'tsv' ? '\t' : ',';
		const bom = format === 'csv' ? '\uFEFF' : ''; // BOM は CSV のみ

		// タイトルを追加
		let result = bom + `${title}\r\n`;

		// ヘッダー行を生成
		result += headers.map(h => String(h)).join(delimiter) + '\r\n';

		// データ行を生成
		data.forEach(row => {
			const rowData = row.map(cell => {
				let str = String(cell === null || cell === undefined ? '' : cell);
				// 区切り文字(,)、ダブルクォート(")、または改行が含まれる場合はセルをダブルクォートで囲む
				if (str.includes(delimiter) || str.includes('"') || str.includes('\n')) {
					// セル内のダブルクォートは2つ重ねてエスケープ
					str = '"' + str.replace(/"/g, '""') + '"';
				}
				return str;
			}).join(delimiter);
			result += rowData + '\r\n';
		});
		return result.replaceAll('null', '');
	}

	// 2025.10.10 追加
	function makeCaption() {
		let caption = option.caption || '';
		return caption === '' ? lastUpdate : `${caption} (${lastUpdate})`;
	}

	// 全列横断フィルター実行関数（スペース区切りAND ＋ |区切りOR対応）
	let isCrossFiltering = false;
	function applyCrossFilter(inputText = '') {
		const filtersPlugin = table.getPlugin('filters');
		const searchVisualCol = table.toVisualColumn(0); // 物理0列目の現在の表示インデックスを取得

		filtersPlugin.removeConditions(searchVisualCol);

		const trimmed = inputText.trim();
		if (trimmed !== '') {
			let regexes;
			if (typeof strconv === 'function' && typeof strNormalize === 'function' && typeof String.prototype.toHan === 'function') {
				const toRegExpSource = (term, opt) => strconv(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opt);
				// 1. 先に半角化して連続する '|' の前後の空白を詰め、スペースでAND条件ごとに分割
				const hanText = inputText.toHan().trim().replace(/\s*\|\s*/g, '|');
				const andTerms = hanText.split(/\s+/).filter(Boolean);

				regexes = andTerms.map(andTerm => {
					// 2. 各AND条件の中を '|' で分割してOR条件の配列にする
					const orTerms = andTerm.split('|').filter(Boolean);
					const patterns = orTerms.map(term => {
						const org = toRegExpSource(term, 'c');
						const hiraNorm = strNormalize(term).replaceAll('。', '.');
						const hira = toRegExpSource(hiraNorm, 'r') || org;
						return `${org}|${hira}`;
					});
					return new RegExp(`(?:${patterns.join('|')})`);
				});
			} else {
				const hanText = trimmed.replace(/｜/g, '|').replace(/\s*\|\s*/g, '|');
				const andTerms = hanText.toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
				regexes = andTerms.map(andTerm => {
					const orTerms = andTerm.split('|').filter(Boolean);
					const patterns = orTerms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
					return new RegExp(`(?:${patterns.join('|')})`);
				});
			}

			if (regexes.length > 0) {
				const matchedValues = [];
				for (let i = 0; i < data.length; i++) {
					const val = data[i][SEARCH_COL_KEY];
					if (regexes.every(re => re.test(val))) {
						matchedValues.push(val);
					}
				}
				filtersPlugin.addCondition(searchVisualCol, 'by_value', [matchedValues]);
			}
		}

		filtersPlugin.filter();
	}

	function handleCrossFilter() {
		if (isCrossFiltering || !crossFilterInput || !crossFilterButton) return;
		isCrossFiltering = true;
		try {
			if (crossFilterButton.textContent === '解除') {
				crossFilterInput.value = '';
			}
			const val = crossFilterInput.value;
			applyCrossFilter(val);

			crossFilterButton.textContent = val.trim() === '' ? '絞込' : '解除';
			if (crossFilterButton.textContent === '解除') {
				crossFilterInput.blur();
			}
		} finally {
			isCrossFiltering = false;
		}
	}

	if (crossFilterButton && crossFilterInput) {
		const defaultBtnText = '絞込';
		crossFilterButton.addEventListener('click', handleCrossFilter);
		crossFilterButton.addEventListener('mousedown', (e) => {
			if (document.activeElement === crossFilterInput) e.preventDefault();
		});
		crossFilterInput.addEventListener('change', handleCrossFilter);
		crossFilterInput.addEventListener('input', (e) => {
			if (e.target.value === '') {
				if (typeof isMobile === 'undefined' || !isMobile) {
					handleCrossFilter();
				} else {
					crossFilterButton.textContent = defaultBtnText;
				}
			} else if (crossFilterButton.textContent === '解除') {
				crossFilterButton.textContent = defaultBtnText;
			}
		});
	}

	let historySelectedIndex = -1;

	function renderCrossFilterHistory(filterKeyword = '') {
		if (!crossFilterHistoryList) return;
		const allHistory = getCrossFilterHistory();
		// 入力途中の文字があれば部分一致で絞り込み（空なら全件表示）
		const kw = filterKeyword.trim().toLowerCase();
		const filtered = kw
			? allHistory.filter(item => item.toLowerCase().includes(kw))
			: allHistory;

		historySelectedIndex = -1;
		if (filtered.length === 0) {
			crossFilterHistoryList.innerHTML = '';
			crossFilterHistoryList.classList.add('hidden');
			return;
		}

		crossFilterHistoryList.innerHTML = filtered.map((item, idx) => {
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
		crossFilterHistoryList.classList.remove('hidden');
	}

	function hideCrossFilterHistory() {
		if (!crossFilterHistoryList) return;
		crossFilterHistoryList.classList.add('hidden');
		historySelectedIndex = -1;
	}

	function updateHistorySelection(items) {
		items.forEach((li, idx) => {
			const active = idx === historySelectedIndex;
			li.classList.toggle('active', active);
			if (active) {
				li.scrollIntoView({ block: 'nearest' });
				crossFilterInput.value = li.dataset.value;
				if (crossFilterButton && crossFilterButton.textContent === '解除') {
					crossFilterButton.textContent = '絞込';
				}
			}
		});
	}

	function handleCrossFilter(saveHistory = true) {
		if (isCrossFiltering || !crossFilterInput || !crossFilterButton) return;
		isCrossFiltering = true;
		try {
			if (crossFilterButton.textContent === '解除') {
				crossFilterInput.value = '';
			}
			const val = crossFilterInput.value;
			applyCrossFilter(val);
			hideCrossFilterHistory();

			// 結果が1件以上あり、ユーザー操作による検索の場合のみ履歴保存
			if (saveHistory && val.trim() !== '' && table.countRows() > 0) {
				saveCrossFilterHistory(val);
			}

			crossFilterButton.textContent = val.trim() === '' ? '絞込' : '解除';
			if (crossFilterButton.textContent === '解除') {
				crossFilterInput.blur();
			}
		} finally {
			isCrossFiltering = false;
		}
	}

	if (crossFilterButton && crossFilterInput && crossFilterHistoryList) {
		const defaultBtnText = '絞込';

		crossFilterButton.addEventListener('click', () => handleCrossFilter(true));
		crossFilterButton.addEventListener('mousedown', (e) => {
			if (document.activeElement === crossFilterInput) e.preventDefault();
		});

		// プログラム発火（isTrusted === false、crop.htmlからの自動入力等）は履歴保存しない
		crossFilterInput.addEventListener('change', (e) => handleCrossFilter(e.isTrusted));

		// フォーカス・タップで履歴ドロップダウンを表示
		crossFilterInput.addEventListener('focus', () => {
			renderCrossFilterHistory(crossFilterInput.value);
		});
		crossFilterInput.addEventListener('click', () => {
			if (crossFilterHistoryList.classList.contains('hidden')) {
				renderCrossFilterHistory(crossFilterInput.value);
			}
		});

		crossFilterInput.addEventListener('input', (e) => {
			const val = e.target.value;
			if (val === '') {
				if (typeof isMobile === 'undefined' || !isMobile) {
					handleCrossFilter(false);
				} else {
					crossFilterButton.textContent = defaultBtnText;
				}
				renderCrossFilterHistory('');
			} else {
				if (crossFilterButton.textContent === '解除') {
					crossFilterButton.textContent = defaultBtnText;
				}
				renderCrossFilterHistory(val);
			}
		});

		// 物理キーボードの上下カーソル・Enter・Esc操作
		crossFilterInput.addEventListener('keydown', (e) => {
			const isHidden = crossFilterHistoryList.classList.contains('hidden');
			const items = Array.from(crossFilterHistoryList.querySelectorAll('li'));

			if (e.key === 'ArrowDown') {
				e.preventDefault();
				if (isHidden) {
					renderCrossFilterHistory(crossFilterInput.value);
					return;
				}
				if (items.length > 0) {
					historySelectedIndex = (historySelectedIndex + 1) % items.length;
					updateHistorySelection(items);
				}
			} else if (e.key === 'ArrowUp') {
				e.preventDefault();
				if (isHidden) {
					renderCrossFilterHistory(crossFilterInput.value);
					return;
				}
				if (items.length > 0) {
					historySelectedIndex = (historySelectedIndex - 1 + items.length) % items.length;
					updateHistorySelection(items);
				}
			} else if (e.key === 'Escape') {
				if (!isHidden) {
					e.preventDefault();
					hideCrossFilterHistory();
				}
			} else if (e.key === 'Enter') {
				e.preventDefault();
				handleCrossFilter(true);
			}
		});

		// 履歴項目のタップ選択・削除（blur より先に発火させるため mousedown を使用）
		crossFilterHistoryList.addEventListener('mousedown', (e) => {
			e.preventDefault(); // input の blur を抑止
			const delBtn = e.target.closest('.history-del');
			const li = e.target.closest('li');
			if (!li) return;

			const val = li.dataset.value;
			if (delBtn) {
				removeCrossFilterHistoryItem(val);
				renderCrossFilterHistory(crossFilterInput.value);
			} else {
				crossFilterInput.value = val;
				if (crossFilterButton.textContent === '解除') {
					crossFilterButton.textContent = defaultBtnText;
				}
				handleCrossFilter(true);
			}
		});

		// 入力欄からフォーカスが外れたらドロップダウンを閉じる
		crossFilterInput.addEventListener('blur', () => {
			hideCrossFilterHistory();
		});
	}

	filterClear.addEventListener('click', () => {
		if (crossFilterInput) crossFilterInput.value = '';
		if (crossFilterButton) crossFilterButton.textContent = '絞込';

		const filtersPlugin = table.getPlugin('filters');
		filtersPlugin.clearConditions();
		filtersPlugin.filter();
		resetContainerWidth(table);
		table.render();
		updateRowsSelect(table);
		updateContainerRect(table);
		updatePageSize(table);
	});

	showAllColumnsButton.addEventListener('click', () => {
		showAllColumns(table);
	});

	exportButtons['copy'].addEventListener('click', async () => {
		if (isEmpty()) return;
	
		try {
			await dispStatus('データを準備中');
			const { headers, data } = getVisibleData();
			const tsvData = convertCsv('tsv', makeCaption(), headers, data); // TSV 形式で生成 // 2025.10.10 修正

			await dispStatus('クリップボードにコピー中');
			await navigator.clipboard.writeText(tsvData);

			await dispStatus(`表示中の ${table.countRows()} 件のデータをクリップボードにコピーしました`, 3000);
		} catch (err) {
			console.error('クリップボードへのコピーに失敗しました', err);
			await dispStatus(`クリップボードへのコピーに失敗しました: ${err}`, 3000);
		}
	});

	exportButtons['csv'].addEventListener('click', async () => {
		if (isEmpty()) return;

		try {
			await dispStatus('データを準備中');
			const { headers, data } = getVisibleData();
			const csvData = convertCsv('csv', makeCaption(), headers, data); // BOM 付き CSV 形式で生成 // 2025.10.10 修正

			await dispStatus('CSV ファイル生成中');
			//const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8' });
			//saveAs(blob, `${makeFileName()}.csv`);
			saveFile(csvData, '.csv', option.caption);

			await dispStatus(`表示中の ${table.countRows()} 件のデータを CSV ファイルとして保存しました`, 3000);
		} catch (err) {
			console.error('CSV ファイルの保存に失敗しました', err);
			await dispStatus(`CSV ファイルの保存に失敗しました: ${err}`, 3000);
		}
	});

	exportButtons['xls'].addEventListener('click', async () => {
		if (isEmpty()) return;

		try {
			await dispStatus('データを準備中。大きな表では時間がかかります。');

			// ExcelJS で Workbook 作成
			const workbook = new ExcelJS.Workbook();
			const worksheet = workbook.addWorksheet('Sheet1');

			const { headers, data, widths } = getVisibleData();
			
			// ヘッダー行を追加
			worksheet.addRow(headers);
		
			// データ行を追加
			data.forEach(row => worksheet.addRow(row));

			// 列幅を設定（ピクセルを Excel の文字数単位に変換）
			worksheet.columns = headers.map((header, index) => ({
				header,
				key: `col${index}`,
				width: (widths[index] > 0 ? widths[index] : 100) / 7, // ピクセルを文字数に変換（近似値）
			}));

			// タイトル行追加
			worksheet.spliceRows(1, 0, [ makeCaption()]); // 2025.10.10 修正

			// すべてのセルにフォントスタイルを適用する
			const fontExcel = localStorage.getItem('fontExcel') || '游ゴシック';
			worksheet.eachRow({ includeEmpty: true }, function(row, rowNumber) {
				row.eachCell({ includeEmpty: true }, function(cell, colNumber) {
					cell.font = { name: fontExcel, size: 10 };
				});
			});

			// Excel ファイルを生成してダウンロード
			await dispStatus('Excel ファイル生成中');
			workbook.xlsx.writeBuffer().then(buffer => {
				//const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
				//saveAs(blob, `${makeFileName()}.xlsx`);
				saveFile(buffer, '.xlsx', option.caption)
			});
			await dispStatus(`表示中の ${table.countRows()} 件のデータを Excel ファイルとして保存しました。`, 3000);
		} catch(err) {
			console.error('Excel ファイルの保存に失敗しました', err);
			await dispStatus(`Excel ファイルの保存に失敗しました: ${err}`, 3000);
		}
	});

	exportButtons['html'].addEventListener('click', async () => {
		if (isEmpty()) return;

		try {
			await dispStatus('HTML ファイルを準備中...');

			const theme = getCurrentTheme(); // 'light' or 'dark'
			const title = `${new Date().toLocaleString()}`;
			const caption = makeCaption();
			const { headers, data, widths } = getVisibleData();

			// テーブル全体の幅を計算
			const tableWidth = widths.reduce((sum, width) => sum + width, 0);

			let colgroup = '';
			widths.forEach(width => {
				colgroup += `<col style="width: ${width}px;">`;
			});

			let thead = '<tr>';
			headers.forEach((header) => {
				thead += `<th>${header}</th>`;
			});
			thead += '</tr>';

			let tbody = '';
			data.forEach((row, index) => {
				const rowClass = index % 2 === 0 ? 'ht__row_odd' : 'ht__row_even';
				tbody += `<tr class="${rowClass}">`;
				row.forEach((cell, i) => {
					tbody += `<td>${cell === null || cell === undefined ? '' : cell}</td>`;
				});
				tbody += '</tr>\n';
			});

			// プレビュー用のデータをsessionStorageに保存
			const previewData = {
				theme: theme,
				title: title,
				caption: caption,
				colgroup: colgroup,
				thead: thead,
				tbody: tbody,
				table_width: tableWidth
			};
			const previewId = `preview_${Date.now()}`;
			sessionStorage.setItem(previewId, JSON.stringify(previewData));

			await dispStatus('HTML ファイルを生成中...');
			// preview.html 開発中はキャッシュを回避するためにタイムスタンプをクエリパラメータに追加
			//const url = `preview.html?cachebust=${Date.now()}#${previewId}`;
			const url = `./previews/autosize.html#${previewId}`;
			window.open(url, '_blank');

			await dispStatus(`表示中の ${table.countRows()} 件のデータを新しいタブで開きました。`, 3000);
		} catch (err) {
			console.error('HTML ファイルの保存に失敗しました', err);
			await dispStatus(`HTML ファイルの保存に失敗しました: ${err}`, 3000);
		}
	});

	// オーバーレイスクロールバーの🔼ボタンが消える対策
	tableContainer.addEventListener('mousemove', (e) => {
		// 非オーバーレイスクロールバーなら何もしない
		if (scrollbarWidth > 0) return;

		// 必要なコンテナが取得できない場合は何もしない
		const masterHolder = tableContainer.querySelector('.ht_master .wtHolder');
		const cloneTop = tableContainer.querySelector('.ht_clone_top');
		const wtHolderTop = cloneTop.querySelector('.wtHolder');
		if (!masterHolder || !cloneTop || !wtHolderTop) return;

		// 垂直スクロールバーが出ていない時は何もしない
		if (masterHolder.scrollHeight <= masterHolder.clientHeight) return;

		// コンテナの右端の座標を取得
		const rect = tableContainer.getBoundingClientRect();
		// マウスのX座標が、右端からスクロールバー幅（overlayScrollbarWidth）のエリア内にあるかチェック
		const isHoveringScrollbar = (e.clientX >= rect.right - overlayScrollbarWidth && e.clientX <= rect.right);
		const masterWidth = masterHolder.offsetWidth;

		if (isHoveringScrollbar) {
			// --- 💡 スクロールバーの上にマウスがある時（ヘッダを引っ込めて🔼ボタンを露出） ---
			// 既に削られていない場合のみ実行（多重実行防止）
			if (wtHolderTop.offsetWidth === masterWidth) {
				cloneTop.style.setProperty('width', `${masterWidth - overlayScrollbarWidth}px`, 'important');
				wtHolderTop.style.setProperty('width', `${masterWidth - overlayScrollbarWidth}px`, 'important');
			}
		} else {
			// --- 枠内だけど、スクロールバー以外の場所にマウスがある時（ヘッダを100%に戻す） ---
			cloneTop.style.removeProperty('width');
			wtHolderTop.style.removeProperty('width');
			cloneTop.style.width = `${masterWidth}px`;
			wtHolderTop.style.width = `${masterWidth}px`;
		}
	}, { passive: true });

	tabExecuted = !nores;
	return table;
}

async function saveFile(content, ext, caption = '') {
	ext = ext.toLowerCase();
	let mimeType;
	if (ext === '.xlsx') {
		mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
	} else {
		mimeType = 'text/csv';
	}

	let format = { year: 'numeric', month: '2-digit', day: '2-digit' };
	if (!caption) {
		format = {...format, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
		caption = 'export';
	}
	const now = new Date();
	const formattedDate = now.toLocaleString('ja-JP', format).replace(/[\/:]/g, '').replace(' ', '-');
	const filename = caption + '_' + formattedDate + ext;

	// ファイルシステム API 非対応ブラウザ用ダウンロード型保存
	if (!isFileSystemAccessSupported) {
		const blob = new Blob([content], { type: mimeType });
		saveAs(blob, filename);
		return;
	}

	// ファイルシステム API 保存
	const description = ext === '.xlsx' ? 'Excel Files' : 'CSV Files';
	const fileType = { description: description, accept: { [mimeType]: [ext] } };
	const fileHandle = await window.showSaveFilePicker({
		suggestedName: filename,
		types: [fileType]
	});
	const writable = await fileHandle.createWritable();
	await writable.write(content);
	await writable.close();

}

function resetTables(tables, selector = '#result') {
	const isArray = Array.isArray(tables);
	if (!isArray) tables = [tables];
	tables.forEach(table => {
		if (table !== null && typeof table.destroy === 'function') {
			table.destroy();
		}
	});
	const resultDiv = document.querySelector(selector);
	resultDiv.innerHTML = ""; // クリア
	tabExecuted = false;
	return isArray ? [] : null;
}

// 行データダイアログ表示関数
function showRowDataDialog(rowData, columns, headers) {
	// 既存のダイアログがあれば削除
	const existingDialog = document.getElementById('row-data-dialog');
	if (existingDialog) {
		existingDialog.remove();
	}

	const dialog = document.createElement('dialog');
	dialog.id = 'row-data-dialog';
	dialog.style.outline = 'none'; // 初回表示時の外郭線を消す
	let isMouseDownOnBackdrop = false;
	let startRect = null;
	let posStyle = '';
	// ローカルストレージに保存された位置・サイズを復元 デフォルト CSS の max-width, max-height は vw, vh 指定なのでサイズ計算は不要
	const savedPos = localStorage.getItem('rowDataDialogPosition');
	if (savedPos) {
		//console.log(savedPos);
		try {
			const pos = JSON.parse(savedPos);
			if (pos.left) posStyle += `left: ${pos.left};`;
			if (pos.top) posStyle += `top: ${pos.top};`;
			if (pos.width) posStyle += `width: ${pos.width};`;
			if (pos.height) posStyle += `height: ${pos.height};`;
			if (posStyle) dialog.style.cssText = posStyle;
		} catch (e) {
			// JSON パースエラー時はデフォルト CSS を使用
		}
	}
	const container = document.createElement('div');
	container.className = 'row-data-container';

	const headerDiv = document.createElement('div');
	headerDiv.className = 'row-data-header';
	headerDiv.innerHTML = '<span>詳細データ</span>';

	const closeBtn = document.createElement('span');
	closeBtn.className = 'row-data-close';
	closeBtn.textContent = '×';
	closeBtn.onclick = () => dialog.close();
	headerDiv.appendChild(closeBtn);

	headerDiv.addEventListener('mousedown', (e) => {
		if (e.target === closeBtn) return;
		e.preventDefault();
		const rect = dialog.getBoundingClientRect();
		const shiftX = e.clientX - rect.left;
		const shiftY = e.clientY - rect.top;

		dialog.style.margin = '0';
		dialog.style.left = rect.left + 'px';
		dialog.style.top = rect.top + 'px';

		const onMouseMove = (e) => {
			dialog.style.left = (e.clientX - shiftX) + 'px';
			dialog.style.top = (e.clientY - shiftY) + 'px';
		};

		const onMouseUp = () => {
			document.removeEventListener('mousemove', onMouseMove);
			document.removeEventListener('mouseup', onMouseUp);
		};

		document.addEventListener('mousemove', onMouseMove);
		document.addEventListener('mouseup', onMouseUp);
	});

	const contentDiv = document.createElement('div');
	contentDiv.className = 'row-data-content';

	const tableEl = document.createElement('table');
	tableEl.className = 'row-data-table';

	columns.forEach((col, index) => {
		const key = col.data;
		const label = headers[index];
		const value = rowData[key];

		if (key === 'int_search' || value === null || value === '') return;

		const tr = document.createElement('tr');

		const th = document.createElement('th');
		th.textContent = label;

		const td = document.createElement('td');
		td.textContent = value !== null && value !== undefined ? value : '';

		tr.appendChild(th);
		tr.appendChild(td);
		tableEl.appendChild(tr);
	});

	contentDiv.appendChild(tableEl);
	container.appendChild(headerDiv);
	container.appendChild(contentDiv);
	dialog.appendChild(container);

	document.body.appendChild(dialog);

	dialog.addEventListener('mousedown', () => {
		startRect = dialog.getBoundingClientRect();
	});

	const onDocumentMouseUp = () => {
		if (!startRect) return;
		if (!document.body.contains(dialog)) {
			startRect = null;
			return;
		}
		const rect = dialog.getBoundingClientRect();
		if (rect.left !== startRect.left || rect.top !== startRect.top ||
			rect.width !== startRect.width || rect.height !== startRect.height) {
			localStorage.setItem('rowDataDialogPosition', JSON.stringify({
				left: rect.left + 'px',
				top: rect.top + 'px',
				width: rect.width + 'px',
				height: rect.height + 'px'
			}));
		}
		startRect = null;
	};

	document.addEventListener('mouseup', onDocumentMouseUp);
	dialog.addEventListener('close', () => {
		document.removeEventListener('mouseup', onDocumentMouseUp);
		dialog.remove();
	});

	dialog.addEventListener('mousedown', (event) => {
		if (event.target === dialog) {
			const rect = dialog.getBoundingClientRect();
			const isInDialog = (rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
				rect.left <= event.clientX && event.clientX <= rect.left + rect.width);
			isMouseDownOnBackdrop = !isInDialog;
		} else {
			isMouseDownOnBackdrop = false;
		}
	});

	dialog.addEventListener('click', (event) => {
		if (event.target === dialog) {
			if (!isMouseDownOnBackdrop) return;
			const rect = dialog.getBoundingClientRect();
			const isInDialog = (rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
				rect.left <= event.clientX && event.clientX <= rect.left + rect.width);
			if (!isInDialog) {
				dialog.close();
			}
		}
	});

	dialog.showModal();
}

async function updateTableWidth(hot, containerWidth) {
	if (!hot) return;
	//const containerWidth = document.querySelector('#resultPane').getBoundingClientRect().width - 30;
	const tableWidth = hot.getTableWidth();
	const tableContainer = hot.rootElement;
	//const wtHolder = tableContainer.querySelector('.wtHolder').style;
	const wtHider = tableContainer.querySelector('.wtHider').style;
	const wtHiderWidth = parseFloat(wtHider.width);
	const singleCol = hot.countCols() === 2;
	if (singleCol) {
		hot.updateSettings({ width: containerWidth, height: 'auto' });
	}	else if (tableWidth > containerWidth || wtHiderWidth > containerWidth || wtHiderWidth > tableWidth) {
		const pagination = hot.getSettings().pagination !== false;
		const totalWidth = wtHiderWidth + scrollbarWidth;// コンテナより幅が狭いテーブルのテーブル幅
		const newWidth = pagination && (totalWidth < containerWidth) ? totalWidth : containerWidth;
		let options = {};
		options['width'] = newWidth;
		const tableHeight = hot.getTableHeight();
		const oldScrollbarHeight = (scrollbarWidth > 0) && (wtHiderWidth > tableWidth) ? scrollbarWidth : 0;
		const newScrollbarHeight = (scrollbarWidth > 0) && (wtHiderWidth > newWidth) ? scrollbarWidth : 0;
		const offsetHeight = newScrollbarHeight - oldScrollbarHeight;
		if (offsetHeight !== 0) options['height'] = tableHeight + offsetHeight;
		hot.updateSettings(options);
	}
	await new Promise(resolve => setTimeout(resolve, 0)); // イベントループを入れておかないと edge は反応が極端に鈍くなることがある
}

// resultPane リサイズへの追従設定
///* デバウンスタイマー版
// リサイズ時のシングルカラムテーブルの表示の乱れ(スクロールバーの点滅)がない
// edge で反応が鈍くなることが少ない
window.addEventListener('DOMContentLoaded', () => {
	const resultPane = document.querySelector('#resultPane');
	if (!resultPane) return;
	getScrollbarWidth(); // スクロールバーの太さ設定
	let resizeTimer;
	let currentWidth = resultPane.getBoundingClientRect().width;
	const observer = new ResizeObserver((entries) => {
		const containerWidth =  resultPane.getBoundingClientRect().width;
		if (currentWidth === containerWidth) return;
		currentWidth = containerWidth;
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => {
			const isArray = Array.isArray(tables);
			if (!isArray) {
				updateTableWidth(tables, containerWidth - 30);
			} else {
				tables.forEach(table => {
					updateTableWidth(table, containerWidth - 30);
				});
			}
		}, 50); // デバウンス待機時間： 100ms だと edge は反応が極端に鈍くなることがある
	});
	observer.observe(resultPane);

});
