const CACHE_NAME = 'acfinder-assets-v6.70r10'; // バージョンを上げる
const ASSETS_TO_CACHE = [
	'./custom.js',
	'./header.js',
	'./loader.js',
	'./table.js',
	'./crop.js',
	'./pest.js',
	'./chem.js',
	'./filer.js',
	'./theme.js',
	'./pestplan.js',
	'./common.css',
	'./loader.css',
	'./table.css',
	'./crop.css',
	'./filer.css',
	'./editor.css',
	'./pestplan.css',
	'./icons.svg',
	'./init_create_view.sql',
	'./',
	'./index.html',
	'./crop.html',
	'./pest.html',
	'./chem.html',
	'./sql.html',
	'./pestplan.html',
	'./pesticides-pests.html',
	'./pesticides-crops.html',
	'./rac_moa.html',
	'./feedrice.html',
	'./notice.html',
	'./acisupdate.html',
	'./proc.html',
	'./prop.html',
	'./mob-crop.html',
	'./mob-pest.html',
	'./mob-chem.html',
	'./mob-pa-rec.html',
	'./mob-feedrice.html',
	'./stdsql.zip',
	'./previews/preview.js',
	'./previews/preview.css',
	'./previews/preview.html',
	'./previews/autosize.html',
	'./previews/resizable.html',
	'./manifest.json',
	'../android-chrome-192x192.png',
	'../apple-touch-icon-180x180.png',
	// 外部ライブラリもキャッシュしてオフライン対応を強化
	'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.js',
	'https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.wasm',
	'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
	'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
	'https://cdn.jsdelivr.net/npm/file-saver@2.0.5/dist/FileSaver.min.js',
	'https://cdn.jsdelivr.net/npm/handsontable@18.0.0/dist/handsontable.full.min.js',
	'https://cdn.jsdelivr.net/npm/handsontable@18.0.0/dist/languages/ja-JP.js',
	'https://cdn.jsdelivr.net/npm/handsontable@18.0.0/styles/handsontable.min.css',
	'https://cdn.jsdelivr.net/npm/handsontable@18.0.0/styles/ht-theme-classic.min.css',
	'https://cdn.jsdelivr.net/npm/infinite-tree@1.18.0/dist/infinite-tree.min.js',
	'https://cdn.jsdelivr.net/npm/infinite-tree@1.18.0/dist/infinite-tree.css',
	'https://cdn.jsdelivr.net/npm/@koozaki/romaji-conv@2.0.35/dist/romaji-conv.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/lib/codemirror.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/mode/sql/sql.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/edit/matchbrackets.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/hint/show-hint.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/hint/sql-hint.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/selection/active-line.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/search/searchcursor.js',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/lib/codemirror.css',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/theme/eclipse.css',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/theme/darcula.css',
	'https://cdn.jsdelivr.net/npm/codemirror@5.65.21/addon/hint/show-hint.css',
	'https://cdn.jsdelivr.net/npm/codemirror-colorpicker@1.9.80/dist/codemirror-colorpicker.css',
	'https://cdn.jsdelivr.net/npm/codemirror-colorpicker@1.9.80/dist/codemirror-colorpicker.min.js',
	'https://cdn.jsdelivr.net/npm/swiper@12.1.4/swiper-bundle.min.js',
	'https://cdn.jsdelivr.net/npm/swiper@12.1.4/swiper-bundle.min.css'
];

// install イベントリスナー
self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) => {
			return Promise.all(
				ASSETS_TO_CACHE.map(async (url) => {
					const response = await fetch(url, { cache: 'reload' });
					if (response.ok) {
						return await cache.put(url, response);
					}
					// custom.js が存在しない（404）場合はエラーにせずスキップ
					if (url === './custom.js' && response.status === 404) {
						console.log('[SW] Optional asset not found (skipped): ./custom.js');
						return;
					}
					throw new Error(`HTTP ${response.status} for ${url}`);
				})
			);
		}).then(() => {
			console.log('[SW] Install completed (all assets cached)');
			return self.skipWaiting();
		}).catch(async (err) => {
			console.error('[SW] Install aborted due to fetch failure:', err);
			await caches.delete(CACHE_NAME); // 中途半端なキャッシュを破棄
			throw err; // ブラウザにインストール失敗を伝えて既存SWを維持
		})
	);
});

// Background Sync イベントリスナー
self.addEventListener('sync', (event) => {
	if (event.tag === 'download-db-update') {
		event.waitUntil(downloadAndCacheUpdate());
	}
});

// メッセージイベントリスナーを追加
self.addEventListener('message', (event) => {
	if (event.data && event.data.type === 'download-db-update') {
		event.waitUntil(downloadAndCacheUpdate());
	}
});

// バックグラウンドでのダウンロードと IndexedDB 保存処理
async function downloadAndCacheUpdate() {
	const dbName = 'fileCacheDB';
	const storeName = 'files';
	const filesToUpdate = [
		{ name: 'acis.zip', url: 'https://raw.githubusercontent.com/macs-labo/macs/main/data/acis.zip' },
		{ name: 'spec.zip', url: 'https://raw.githubusercontent.com/macs-labo/macs/main/data/spec.zip' },
		{ name: 'acisupdate.zip', url: 'https://macs.kabe.info/data/acisupdate.zip' }
	];

	// IndexedDB を開く (loader.js と同じ構成)
	const db = await new Promise((resolve, reject) => {
		const request = indexedDB.open(dbName, 1);
		request.onupgradeneeded = (event) => {
			const db = event.target.result;
			if (!db.objectStoreNames.contains(storeName)) {
				db.createObjectStore(storeName, { keyPath: 'fileName' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});

	for (const file of filesToUpdate) {
		try {
			// HTTPキャッシュを完全に無視して最新を取得
			const response = await fetch(file.url, { cache: 'no-store' });
			if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
			
			const blob = await response.blob();
			const timestamp = response.headers.get('Last-Modified') || new Date().toUTCString();

			await new Promise((resolve, reject) => {
				const transaction = db.transaction(storeName, 'readwrite');
				const store = transaction.objectStore(storeName);
				const request = store.put({ fileName: file.name, blob, timestamp });
				request.onsuccess = () => resolve();
				request.onerror = () => reject(request.error);
			});
			console.log(`[SW] Background update saved: ${file.name}`);
		} catch (err) {
			console.error(`[SW] Failed to update ${file.name}:`, err);
		}
	}
	db.close();
}

// Push 通知受信時のイベントリスナー
self.addEventListener('push', (event) => {
	let data = { 
		title: 'ACFinder 更新通知', 
		body: 'データベースが更新されました。',
		tag: 'default-update', // デフォルトのタグ
		type: 'db'             // デフォルトのタイプ (db or app)
	};

	if (event.data) {
		try {
			data = event.data.json();
		} catch (e) {
			data.body = event.data.text();
		}
	}

	const isAppUpdate = data.type === 'app';

	// アプリ本体の更新通知は、公開版と見なされるスコープでのみ表示する
	// /acfinder/ (外部サイト) または /macs/ (GitHub Pages) のいずれかを含むスコープで許可
	if (isAppUpdate && !(self.registration.scope.includes('/acfinder/') || self.registration.scope.includes('/macs/'))) {
		console.log('[SW] App update notification suppressed in non-production or unrecognized scope.');
		return;
	}

	const bodyText = isAppUpdate ? `${data.body}\n今すぐアップデート版をダウンロードしますか？` : `${data.body}\nバックグラウンドダウンロード予約しますか？`;

	const options = {
		body: bodyText,
		icon: './android-chrome-192x192.png',
		badge: './android-chrome-192x192.png',
		// YAML側で設定した tag (acis-update や spec-update) を使用する
		// これにより、ACISとSPECが同時に更新されても両方の通知が表示されます
		tag: data.tag || 'general-update', 
		renotify: true,
		actions: [
			{ action: 'reserve-download', title: 'OK' }
		],
		data: data // ペイロード全体を保持（notice.htmlへの引き継ぎ用）
	};

	event.waitUntil(
		self.registration.showNotification(data.title, options)
	);
});

// 通知クリック時のイベントリスナー
self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const payload = event.notification.data || {};

	// 「OK」ボタンがクリックされた場合
	if (event.action === 'reserve-download') {
		if (payload.type === 'app') {
			// アプリ自体の更新の場合: Service Worker の更新をチェック
			// これによりバックグラウンドで新しい ASSETS_TO_CACHE のダウンロードが開始されます
			event.waitUntil(self.registration.update());
		} else {
			// データベースの更新の場合: Background Sync を登録
			if ('sync' in self.registration) {
				event.waitUntil(self.registration.sync.register('download-db-update'));
			} else {
				// Background Sync 非対応ブラウザの場合は直接ダウンロード処理を試みる
				event.waitUntil(downloadAndCacheUpdate());
			}
		}
		return;
	}

	event.waitUntil(
		clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
			// notice.html に JSON ペイロードを Base64 エンコードして渡す
			const params = new URLSearchParams();
			params.set('p', btoa(unescape(encodeURIComponent(JSON.stringify(payload)))));
			const targetUrl = new URL(`./notice.html?${params.toString()}`, self.registration.scope).href;

			for (const client of clientList) {
				if (client.url === targetUrl && 'focus' in client) {
					return client.focus();
				}
			}
			if (clients.openWindow) {
				return clients.openWindow(targetUrl);
			}
		})
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		Promise.all([
			caches.keys().then((keys) => Promise.all(
				keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
			)),
			self.clients.claim() // すぐに現在のページを制御下に置く
		])
	);
});

// セッション管理用の状態変数
let syncSession = null;

function resetSession() {
	if (syncSession?.commitTimer) clearTimeout(syncSession.commitTimer);
	syncSession = null;
}

// 一定時間（1000ms）新規リクエストがなければ全取得完了とみなして一括保存
function scheduleCommit(session) {
	if (session.commitTimer) clearTimeout(session.commitTimer);
	session.commitTimer = setTimeout(async () => {
		if (session.aborted || session.staged.size === 0) return;
		const entries = Array.from(session.staged.entries());
		session.staged.clear();
		try {
			const cache = await caches.open(CACHE_NAME);
			for (const [key, res] of entries) {
				if (!res.bodyUsed) {
					await cache.put(key, res.clone());
				}
			}
			console.log(`[SW] Atomic cache updated (${entries.length} files)`);
		} catch (e) {
			console.error('[SW] Atomic cache commit failed:', e);
		} finally {
			if (syncSession === session) syncSession = null;
		}
	}, 1000);
}

// fetch イベントリスナー
self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);

	// acis.zip, spec.zip, acisupdate.zip は loader.js の IndexedDB ルーチンに任せるため SW ではキャッシュしない
	const dbFiles = ['acis.zip', 'spec.zip', 'acisupdate.zip'];
	if (dbFiles.some(file => url.pathname.endsWith(file))) {
		return; 
	}

	// GET リクエスト以外（POST等）はキャッシュ対象外として普通に fetch
	if (event.request.method !== 'GET') {
		event.respondWith(fetch(event.request));
		return;
	}

	// 1. CDN（バージョン固定ライブラリ）はキャッシュ優先（Cache First）
	if (url.hostname === 'cdn.jsdelivr.net') {
		event.respondWith(
			(async () => {
				const cachedResponse = await caches.match(event.request.url, { ignoreSearch: true });
				if (cachedResponse) {
					return cachedResponse;
				}
				// キャッシュにない場合のみネットワークから取得（念のため5秒タイムアウト付き）
				const controller = new AbortController();
				const timeoutId = setTimeout(() => controller.abort(), 5000);
				try {
					const networkResponse = await fetch(event.request, {
						redirect: 'follow',
						signal: controller.signal
					});
					clearTimeout(timeoutId);
					if (networkResponse && networkResponse.ok) {
						const cache = await caches.open(CACHE_NAME);
						await cache.put(event.request.url, networkResponse.clone());
					}
					return networkResponse;
				} catch (err) {
					clearTimeout(timeoutId);
					return new Response('CDN Offline', { status: 503, statusText: 'Service Unavailable' });
				}
			})()
		);
		return;
	}

	// 自サーバー以外の外部オリジンは SW で介入せずブラウザに任せる
	if (url.origin !== self.location.origin) {
		return;
	}

	// 2. 自サーバーのファイル（アトミック更新 ＋ 段階タイムアウト）
	event.respondWith(
		(async () => {
			const cleanUrl = url.origin + url.pathname;
			const isDirRoot = cleanUrl === self.registration.scope;
			const indexUrl = isDirRoot ? new URL('./index.html', self.registration.scope).href : null;

			const cachedResponse =
				(await caches.match(event.request.url, { ignoreSearch: true })) ||
				(indexUrl ? await caches.match(indexUrl, { ignoreSearch: true }) : null);

			const isNavigate = event.request.mode === 'navigate';

			// ページ遷移（最初の1ファイル）のタイミングでセッションを開始
			if (isNavigate) {
				resetSession();
				syncSession = {
					deadline: Date.now() + 10000, // 全体で最大 10sec
					aborted: false,
					hasCache: Boolean(cachedResponse),
					staged: new Map(),
					commitTimer: null
				};
			}

			const session = syncSession;

			// すでに今回のページ読み込みで1つでも失敗していたら、即座に SW キャッシュを返す
			if (session?.aborted && cachedResponse) {
				return cachedResponse;
			}

			// タイムアウト時間の決定
			let timeoutMs = 8000;
			if (session) {
				const remaining = session.deadline - Date.now();
				if (remaining <= 0) {
					// 全体 10sec を超過していたら中止してキャッシュへ
					session.aborted = true;
					session.staged.clear();
					if (cachedResponse) return cachedResponse;
				}
				// キャッシュがある場合、最初のファイルは 2000ms、以降は残り時間（最大10000ms）
				timeoutMs = isNavigate && cachedResponse ? 2000 : remaining;
			} else if (cachedResponse) {
				timeoutMs = 2000;
			}

			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

			try {
				const networkResponse = await fetch(event.request, {
					redirect: 'follow',
					cache: 'no-cache',
					signal: controller.signal
				});
				clearTimeout(timeoutId);

				const isCustomJs = cleanUrl === new URL('./custom.js', self.location.href).href;

				// custom.js が 404（未設置）の場合は正常扱いとし、他のフェッチを止めない
				if (isCustomJs && networkResponse.status === 404) {
					return networkResponse;
				}

				if (!networkResponse || !networkResponse.ok) {
					throw new Error(`HTTP ${networkResponse?.status}`);
				}

				const isStaticAsset = ASSETS_TO_CACHE.some(
					asset => new URL(asset, self.location.href).href === cleanUrl
				);

				if (isStaticAsset) {
					if (session && !session.aborted) {
						// すぐには書き込まず、未登録のURLのみステージングに一時保存
						if (!session.staged.has(cleanUrl)) {
							session.staged.set(cleanUrl, networkResponse.clone());
						}
						if (indexUrl && !session.staged.has(indexUrl)) {
							session.staged.set(indexUrl, networkResponse.clone());
						}
						scheduleCommit(session);
					} else if (!session) {
						// ナビゲーション外の単発リクエストはそのまま保存
						const cache = await caches.open(CACHE_NAME);
						await cache.put(cleanUrl, networkResponse.clone());
					}
				}

				return networkResponse;
			} catch (err) {
				clearTimeout(timeoutId);

				// 1つでも失敗したら以降のフェッチを中止し、ステージングを破棄
				if (session) {
					session.aborted = true;
					session.staged.clear();
					if (session.commitTimer) clearTimeout(session.commitTimer);
				}

				if (cachedResponse) {
					return cachedResponse;
				}
				return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
			}
		})()
	);
});

