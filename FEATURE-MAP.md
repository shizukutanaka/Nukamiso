# Nukamiso 機能地図（FEATURE-MAP）

作成日: 2026-12-14  
対象: `docs/feature-map-20261212` の基底 `main` コミット `42861ac516c50bd404f7828ec02e8a31c17fab47`

Nukamiso の正規形態は Tauri 2.x デスクトップアプリで、画面と業務ロジックのほぼ全てが単一ファイル `nukamiso.html` に入っている。`src-tauri/` は薄い殻で、Tauri コマンドは公開していない。

この地図の識別子は、作成時に `nukamiso.html`、`tests/`、`src-tauri/`、`locales/` 内の実在を grep / 直接確認したものだけを使う。操作数は実行環境に GUI ブラウザまたは Electron が無かったため、コード上のイベント配線から数えた「設計上の値」である。実機操作による再測定は未検証として明記する。

## 1. 機能一覧

| 機能 | UI / API での到達方法 | 操作対象の識別子 | 備考（上限・既定値） |
|---|---|---|---|
| デスクトップアプリ起動 | ビルド済み Nukamiso を起動。開発時は `cd src-tauri && cargo build` | `src-tauri/src/lib.rs`, `nukamiso_lib::run`, `src-tauri/tauri.conf.json` | 初期ウィンドウ 1200×800。`frontendDist` は `../nukamiso.html`。ネイティブ側コマンド公開なし |
| ブラウザ直接起動 | `nukamiso.html` をブラウザで開く | `NK.version`, `NK.config` | 版は `2.3.0`。`zeroDep` / `singleFile` / `localFirst` / `zeroTelemetry` が true |
| 字幕ファイルを開く | ヘッダー「字幕を開く」→ ファイル選択 | `btnOpenSub`, `fileSub`, `NK.nkValidate`, `NK.parse.auto` | 受付拡張子は `.srt,.vtt,.ass,.txt`。SRT/VTT/ASS を自動判定。タイムスタンプ無しは TXT として 1 行 1 キューに読む |
| 字幕を保存（第1トラック） | ヘッダー「保存形式」で形式選択 → 「保存」 | `selFormat`, `btnSave`, `saveCues`, `NK.serialize` | 形式は SRT/VTT/ASS/TXT。File System Access API が使える環境では保存ダイアログ、使えない環境では `subtitles.<形式>` のダウンロード |
| 字幕キュー表の直接編集 | 「字幕キュー」表の開始・終了・テキスト欄を編集 | `cueBody`, `renderCues`, `commitTimeInput` | 行の入力欄は動的生成で id は無い。時刻は内部ではミリ秒。不正な時刻文字列は確定時に採用されない |
| キュー追加 | 「＋追加」 | `btnAddCue` | 末尾キューの終了時刻、無ければ 0ms から 2,000ms の空キューを追加 |
| キュー分割 | 各行の「分割」 | `NK.cues.split` | 行ボタンは動的生成で id は無い。時刻は中央値で分割。本文に改行があれば最初の改行で前後に分ける |
| キュー結合 | 各行の「結合」 | `NK.cues.merge` | 次の行と結合。時刻順が逆でも本文は時刻順に並べる |
| キュー削除 | 各行の「削除」 | `renderCues` 内の動的削除ボタン | 行ボタンは動的生成で id は無い |
| 全体シフト | 「全体シフト」横の秒数入力 → 「全体シフト」 | `shiftSec`, `btnShift`, `NK.cues.shift` | 入力秒を 1,000 倍して四捨五入。0ms 未満は 0ms、上限は `Number.MAX_SAFE_INTEGER` にクランプ |
| 字幕検証 | ヘッダー「検証」 | `btnValidate`, `issues`, `NK.validateCues`, `showIssues` | 時刻逆行・重なり・空文・長行・表示時間・読み上げ速度を表示。品質系は助言レベルで保存を止めない |
| メディアを開く・再生 | ヘッダー「動画/音声を開く」→ ファイル選択 → 動画プレイヤー | `btnOpenMedia`, `fileMedia`, `media` | 受付は `video/*,audio/*`。ブラウザがデコードできる形式に依存。再生位置に対応するキューを `start <= now < end` でハイライト |
| 波形表示・シーク | メディアパネルの波形キャンバスを開く／クリック | `waveCanvas`, `NK.wave`, `NK.wave.loadFile` | Web Audio + canvas の自前実装。波形ピークは 1,200 バケット。クリック位置に `media.currentTime` を設定 |
| 音声入力（ライブ認識） | メディアパネル「🎙 音声入力開始」→ 話す → 「音声入力停止」 | `btnAsr`, `selAsrLang`, `asrInterim`, `asrUnsupported` | Web Speech API。言語選択は `ja-JP` / `en-US`。非対応ブラウザではボタン無効。Chrome ではブラウザ側のサーバー認識で音声が端末外へ出る旨を UI に表示 |
| ファイルから文字起こし（端末内） | メディアを開く → モデル選択 → 「エンジンをダウンロード」→「文字起こし開始」 | `selTxModel`, `btnTxLoad`, `btnTxStart`, `btnTxCancel`, `txProgress`, `txStatus`, `NK.transcribe` | Transformers.js 3.7.2 と Whisper ONNX q8 を利用者操作時だけ取得。WebGPU 優先、失敗時/非対応時は WASM。30秒単位で処理し中断可能 |
| 字幕焼き込み書き出し | 動画と字幕を用意 → 「焼き込み書き出し」 | `btnBurnStart`, `btnBurnCancel`, `burnProgress`, `burnStatus`, `NK.burn` | canvas + MediaRecorder で端末内再エンコード。出力は `subtitled.mp4` または `subtitled.webm`。処理時間は再生時間とほぼ同じ |
| 第2言語トラック | 「タイミングを複写」→ 第2トラック表を編集 →「第2トラックを保存」 | `btnCopyTiming`, `btnSave2`, `cueBody2`, `state.cues2` | 第1トラックの時刻を複写し、既存の第2トラック本文は index が対応する範囲で保持。保存形式は `selFormat` を共用 |
| ユーザー辞書 | 「ユーザー辞書」の2欄 →「追加」。自動適用はチェックボックス、手動適用は「辞書を全キューに適用」 | `dictFrom`, `dictTo`, `btnDictAdd`, `dictList`, `chkDictAuto`, `btnDictApply`, `NK.dict` | 左から右へ1走査、最長一致優先。置換結果は再走査しない。読み込み・音声入力・文字起こし結果へ自動適用できる |
| UI 言語切替 | ヘッダー右端の言語セレクタ | `selUiLang`, `I18N`, `I18N_META`, `applyI18n` | `locales/manifest.json` で 20 言語。`tests/run-tests.js` は各言語 95 キーを固定 |
| 作業状態の自動保存・復元 | 編集操作で自動保存。次回起動時に復元 | `persist`, `restore`, `NK.sanitizeState`, `nukamiso.state.v1` | localStorage のみ。保存は最後の編集から 300ms 後。壊れた JSON は `nukamiso.state.v1.backup` へ退避を試みる |
| 通信境界 | UI 操作ではなく CSP とコードで規定 | `Content-Security-Policy`, `NK.transcribe.ENGINE_URL` | 既定では通信しない。`connect-src` は jsDelivr / Hugging Face 系の文字起こし取得先だけ。ライブ音声入力のブラウザ認識は例外として UI に開示 |
| コアロジック API | テストまたは開発者コンソールから `NK` 名前空間 | `NK.time`, `NK.parse`, `NK.serialize`, `NK.nkValidate`, `NK.validateCues`, `NK.dict`, `NK.cues`, `NK.transcribe`, `NK.burn`, `NK.sanitizeState` | `tests/run-tests.js` は `/* ==== NK CORE BEGIN ==== */` から `NK CORE END` までを抽出して実行 |
| 実 UI テスト | Electron で `tests/ui-main.js` を実行 | `tests/ui-main.js` | 開く→辞書→編集→検証→復元→保存→焼き込み→言語切替を通す。Electron 実行バイナリと Xvfb が必要 |
| CI / リリースビルド | GitHub Actions。タグ `v*` または手動実行でリリースビルド | `.github/workflows/ci.yml`, `.github/workflows/release.yml` | CI はコアテストと単一ファイル/通信先チェック。リリースは Windows / macOS / Linux 向け Tauri ビルド |
| ロケール束生成 | `node tools/build-locales.js` | `tools/build-locales.js`, `locales/manifest.json` | `locales/*.json` が正本。`nukamiso.html` 内の生成束が古いと `--check` が失敗 |

## 2. 核の流れ

ここでの「最初の成功」は、空の状態から 1 行の字幕を作り、SRT として保存することと定義する。`selFormat` の初期値は SRT なので形式選択は不要。

| # | 操作 | 識別子 | 操作数の性質 |
|---:|---|---|---|
| 1 | アプリを起動する、または `nukamiso.html` を開く | `nukamiso_lib::run` / `nukamiso.html` | 設計上の値 |
| 2 | 「＋追加」を押す | `btnAddCue` | 設計上の値 |
| 3 | 追加された行のテキスト欄へ本文を入力する | `cueBody` 内の動的 `textarea` | 設計上の値（開始 0ms・終了 2,000ms は自動入力済み） |
| 4 | 「保存」を押す | `btnSave` | 設計上の値 |
| 5 | File System Access API が使える環境では保存先を選ぶ | `showSaveFilePicker` / `saveCues` | 設計上の値。Electron や非対応ブラウザではダウンロードへフォールバックし、この操作は無い |

**合計操作数（設計上の値）**: 保存ダイアログがある環境で 5 操作、ダウンロードへフォールバックする環境で 4 操作。手動実機での再測定は未検証。

### 既存字幕の往復（短い代替経路）

| # | 操作 | 識別子 | 操作数の性質 |
|---:|---|---|---|
| 1 | アプリを起動する | `nukamiso_lib::run` / `nukamiso.html` | 設計上の値 |
| 2 | 「字幕を開く」を押す | `btnOpenSub` | 設計上の値 |
| 3 | ファイル選択ダイアログで SRT/VTT/ASS/TXT を選ぶ | `fileSub` | 設計上の値 |
| 4 | 「保存」を押す | `btnSave` | 設計上の値。SRT/VTT/ASS では読み込み形式が `selFormat` に反映される。TXT は unknown 判定からのフォールバックなので反映されない |
| 5 | 保存ダイアログがある環境では保存先を選ぶ | `showSaveFilePicker` / `saveCues` | 設計上の値。フォールバック環境では無し |

**合計操作数（設計上の値）**: 5 操作または 4 操作。`tests/ui-main.js` にはこの往復を含む自動化経路があるが、このレーンでは Electron が無く実行できていない。

### ファイル文字起こしから保存まで（設計上の補助経路）

1. アプリ起動
2. `btnOpenMedia`（「動画/音声を開く」）を押す
3. ファイル選択ダイアログで音声/動画ファイルを選ぶ
4. 任意: `selTxModel` でモデル選択（既定は先頭の Tiny）
5. `btnTxLoad` を押す（このあとのダウンロード待機は操作数に含めない）
6. `btnTxStart` を押す（このあとの文字起こし待機は操作数に含めない）
7. `btnSave` を押す
8. 保存ダイアログがある環境では保存先を選ぶ

操作数は設計上 6〜8 操作（モデル選択と保存先選択の有無で変動。待機は操作数に含めない）。実ネットワークでのエンジン/モデル取得、実音声での推論、所要時間は未検証。

## 3. 上限と定数

| 対象 | 値 | 根拠となる識別子 | 実効値・備考 |
|---|---:|---|---|
| 読み込みキュー数 | 10,000 件 | `SANITIZE_MAX_CUES`, `NK.nkValidate` | 10,000 件ちょうどは全件受理。10,001 件以上は先頭 10,000 件に切り詰め、`issueCuesTruncated` 警告 |
| TXT フォールバック行数 | 10,000 行 | `NK.parse.txt` | 非空行を先頭から 10,000 件まで。各行は 2,000ms 間隔・1,800ms 表示 |
| 読み込み文字数 | 10,000,000 文字 | `SANITIZE_MAX_INPUT_CHARS` | 超過時は解析前に `issueInputTooLarge` エラー。ちょうどの長さは受理 |
| 読み込みファイルの事前バイト上限 | 30,000,003 バイト | `SANITIZE_MAX_INPUT_BYTES`, `NK.MAX_INPUT_BYTES` | `(10,000,000 + 1) * 3` から導出。超過ファイルは `File.text()` 前に `issueFileTooLarge` |
| 復元キュー数 | 第1・第2トラックそれぞれ 10,000 件 | `NK.sanitizeState` | localStorage 復元時のみ適用。無効要素は件数を消費しない |
| 復元辞書件数 | 1,000 件 | `SANITIZE_MAX_DICT` | localStorage 復元時のみ適用。画面からの追加には明示的な件数上限は無い |
| 時刻の安全上限 | 9,007,199,254,740,991ms | `Number.MAX_SAFE_INTEGER`, `NK.time.parse`, `NK.cues.shift` | ミリ秒整数として正確に表せる上限。解析は超過を NaN とし、シフトはクランプ |
| 長行の助言しきい値 | 42 文字/行 | `QC_MAX_LINE_CHARS` | 超過で `issueLongLine`（info）。編集・保存は止めない |
| 表示時間の助言範囲 | 1,000ms 以上 7,000ms 以下 | `QC_MIN_DURATION_MS`, `QC_MAX_DURATION_MS` | 正の長さが 1,000ms 未満、または 7,000ms 超過で助言。境界値ちょうどは clean。`end <= start` は別途 error で、これらの助言は付かない |
| 読み上げ速度の助言しきい値 | 20 文字/秒 | `QC_MAX_CPS` | 改行は文字数に数えない。20.0 CPS ちょうどは clean |
| 追加キューの長さ | 2,000ms | `btnAddCue` のイベント処理 | 末尾の終了時刻、無ければ 0ms から作る |
| 音声入力キュー長の推定 | `max(800ms, 文字数 × 180ms)` | `btnAsr` のイベント処理 | 確定時刻を end、直前確定時刻との関係で start を推定 |
| 自動保存の遅延 | 300ms | `persistSoon` | 連続編集をデバウンス |
| 波形ピーク数 | 1,200 バケット | `NK.wave.loadFile` | 16 サンプル毎に最大振幅を見る簡易ピーク |
| 文字起こしチャンク長 | 30,000ms | `NK.transcribe.CHUNK_MS` | Whisper のコンテキスト窓に合わせた分割 |
| 文字起こしサンプルレート | 16,000Hz mono | `SAMPLE_RATE`, `decodeMediaTo16k` | `OfflineAudioContext` で 16kHz へ変換 |
| 文字起こしモデル数 | 5 種 | `NK.transcribe.MODELS` | Tiny 42MB / Base 80MB / Small 253MB / Medium 780MB / Large v3 Turbo 1,088MB の表示値。実ダウンロード総量はこのレーンでは未確認 |
| 文字起こしエンジン表示サイズ | 約23MB | `NK.transcribe.ENGINE_SIZE_MB` | Transformers.js 3.7.2 の表示用概算。実ダウンロード総量はこのレーンでは未確認 |
| 文字起こし無効長セグメントの補正幅 | 500ms | `NK.transcribe.chunksToCues` | end <= start の場合だけ start+500ms に補正するが、その後の窓端 clamp で短くなり得る。正の長さが 500ms 未満のセグメントは伸ばさないため、全キューの硬い最小長ではない |
| 焼き込み映像フレームレート | 30fps | `canvas.captureStream(30)` | `requestAnimationFrame` と 40ms タイマーの両方で描画を追随 |
| MediaRecorder チャンク間隔 | 250ms | `rec.start(250)` | データ受け取り間隔 |
| 焼き込みビットレート | 2,500,000〜16,000,000 bit/s | `NK.burn.videoBitrate` | `width × height × 5` をクランプ。1920×1080 では 10,368,000 bit/s |
| 焼き込み字幕スタイル | Arial・白字・黒縁・下部中央 | `NK.burn.STYLE` | ASS 出力の Default style を比率で再現。基準高 288 に対し font 48、MarginV 10、Outline 2。行高 1.25、最大幅 92% |
| 焼き込み長尺の目安 | 10分超で失敗することがある、という表示 | `burnInfo` | これは UI に表示される目安であり、コード上の強制上限ではない。実機での長尺検証は未確認 |
| UI 言語 | 20 言語・各 95 キー | `locales/manifest.json`, `tests/run-tests.js` | 20言語は `ja,en,es,de,fr,pt,ko,zh-Hans,zh-Hant,it,ru,uk,pl,nl,hi,id,th,vi,ar,tr` |
| Tauri 初期ウィンドウ | 1200×800 | `src-tauri/tauri.conf.json` | タイトル `Nukamiso` |
| 自動保存キー | `nukamiso.state.v1` | `LS_KEY` | 読み込み失敗時の退避キーは `nukamiso.state.v1.backup` |

## 4. 確かめ方

### コアロジックと定数

```sh
node tests/run-tests.js
```

2026-12-14 のこのレーンでは 379 件合格・0 件失敗だった。テストは fuzz（3,000 回 × 3 形式の往復、2,000 回の garbage input）と、上表の主要な上限・境界値・ロケール整合を固定している。

個別の定数は次で直接確認できる。

```sh
rg -n "SANITIZE_MAX_CUES|SANITIZE_MAX_INPUT_CHARS|SANITIZE_MAX_INPUT_BYTES|QC_MAX_LINE_CHARS|QC_MIN_DURATION_MS|QC_MAX_DURATION_MS|QC_MAX_CPS|SANITIZE_MAX_DICT" nukamiso.html
rg -n "ENGINE_SIZE_MB|MODELS|CHUNK_MS|SAMPLE_RATE|CANDIDATE_MIMES|videoBitrate|captureStream\(30\)|rec\.start\(250\)" nukamiso.html
```

### ロケール束

```sh
node tools/build-locales.js --check
```

言語数と表示名は `locales/manifest.json`、キー数は `locales/ja.json` で確認する。

### 実 UI

Electron 実行バイナリがある環境では次を実行する。

```sh
xvfb-run -a <electron-binary> tests/ui-main.js --no-sandbox
```

このテストは、字幕ファイルを開く、辞書適用、編集、追加、検証、localStorage 復元、保存、実動画への焼き込み、UI 言語切替、スクリーンショット生成を通す。`<electron-binary>` は環境の Electron 実行ファイルに置き換える。今回の作業環境には Electron が無く、このレーンでは未実行。

### 操作数の再測定

1. Tauri 版またはブラウザで空状態から起動する。
2. `btnAddCue`、動的 `textarea`、`btnSave`、保存ダイアログの有無を DevTools の要素 id と照合しながら操作する。
3. 保存ダイアログが出る環境か、ダウンロードへフォールバックする環境かを分けて数える。`saveCues` 内の `isElectron` / `canPicker` が分岐条件。
4. ファイル文字起こしを再測定する場合は、ネットワーク取得を許可したうえで `btnTxLoad` の実ダウンロード容量と `btnTxStart` から完了までの時間を記録する。このレーンでは未検証。

## 未確認と明記する項目

- 手動実機での操作数（GUI 実行環境が無かったため、全て設計上の値）
- `tests/ui-main.js` の実実行（Electron 実行バイナリ不在）
- Transformers.js / Whisper モデルの実ダウンロード総量、実音声推論、WebGPU/WASM の実機性能
- 10分を超える動画の焼き込みメモリ限界
- Chrome 実機での Web Speech API 音声入力
- Tauri 実機での `showSaveFilePicker` 保存ダイアログ動作

## 確かめ方

### テスト/検証コマンド
```bash
node tests/run-tests.js    # ヘッドレス全テスト（2026-12-21 実測: 508 passed）
```
- 実 UI テスト（`tests/ui-main.js`）は Electron 実行バイナリと Xvfb が必要で、上記のヘッドレスゲートには含まれない。
