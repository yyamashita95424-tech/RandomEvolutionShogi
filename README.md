# Random Evolution Shogi (#RanEvoShogi)

敵陣3段で成ると王以外の全9駒種（歩・香・桂・銀・金・角・飛・馬・竜）からランダムに進化する、単一HTML完結型のブラウザ将棋ゲームです。

## 現行バージョン
- **Latest**: `v3467.0` (`index.html` / `random_evolution_shogi_ranevoshogi_v3467_0.html` — 6,478,844 B / 65,512 lines)
  - `v3465.0`（リプレイ進行・自動再生・指し手整形・AI検討パイプライン堅牢化）、`v3466.0`（リプレイ記録・評価値グラフ・転換点・リプレイ起動パイプライン堅牢化）、`v3467.0`（相手隠しデッキ・スカウト報告・正体開示HTML・覚醒カットイン・王/金スロットパイプライン堅牢化）を統合済み
- **依存ライブラリ**: Tailwind CSS (CDN) / PeerJS 1.5.4 (CDN) / Google Fonts

## 遊び方・起動方法
- ローカルで `index.html`（または `random_evolution_shogi_ranevoshogi_v3467_0.html`）をブラウザでそのまま開くだけで動作します。
- [ブラウザで遊ぶ](https://yyamashita95424-tech.github.io/RandomEvolutionShogi/) — GitHub Pages が `main` ブランチのルートから自動公開します。

## ファイル構成
- `index.html` — 現行最新ビルド（`v3467.0` と同一内容・GitHub Pages エントリポイント）
- `random_evolution_shogi_ranevoshogi_v3467_0.html` — 現行最新ビルド（バージョン明記版）
- `RanEvoShogi_Complete_List_v3412.md` — 機能・仕様一覧スナップショット（v3412時点）
- `random_evolution_shogi_v1_stable.docx` — v1 安定版の初期仕様・UI文言リファレンス
- `.gitignore` — バックアップ・一時ファイル除外設定

## 開発方針
- 新規の 0→1 機能追加よりも、既存機能の **1→10（不具合修正・安定性強化・軽量化・バランス調整）** を優先します。
- UI修正時は対象要素のみにスコープを限定した最小差分（minimal-diff）で行い、無関係な画面やグローバルCSSへの波及を避けます。
- 変更後は `node --check` による全インラインJS構文検証および回帰・カオスファズテストを実施します。

## 自動テストと公開

ゲームを遊ぶだけならインストールは不要です。開発では Node.js 24 と Git を使います。
初回と依存関係の変更後にリポジトリ直下で次のコマンドを実行します。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install playwright install chromium
npm test
```

Linux でブラウザの動作に必要なライブラリも用意する場合は、インストール行を
`npx --no-install playwright install --with-deps chromium` にします。
端末の Chromium を使う場合は環境変数 `CHROMIUM_PATH` で実行ファイルを指定できます。
WebRTC に制限がある環境では接続の検査が失敗するため、まず Playwright 標準の Chromium を使ってください。

| 検査 | 内容 |
| --- | --- |
| 静的検査 | 現行 HTML 2ファイルの完全一致、NUL 文字、インライン JavaScript の構文 |
| ゲーム起動 | ゲスト、CPU 練習、81マス、応手、待ったで局面が復元されること |
| ルール | 駒落ち、二歩、行き所のない駒、進化候補・確率、凍結、進化封印、駒打ち禁止、SSR 確定、局面 URL、棋譜の記録時点の状態 |
| 異常入力 | 乱数で選んだ不正座標や部屋 ID などを1,000回検査。環境変数 TEST_SEED で入力生成の種を変更可能。ゲーム内部の乱数は固定しない |
| 友達対局 | 独立した2つのブラウザコンテキストで空 ID、部屋作成、参加、手番、双方向の着手、持ち駒、投了、先後交代の再戦 |

テストではループバック上の PeerServer と実際の WebRTC データ通信を使います。
CDN の代わりに固定バージョンの PeerJS と Tailwind CSS を読み込みます。
外部の中継サーバー、異なる回線間の接続、公開レート戦、全端末・全能力の組み合わせは別途検証します。

GitHub Actions の `shogi-regression` が main 宛て PR と main 更新時に実行されます。
公開前の判定には PR の結果を使います。main 更新後の検査は Pages と並行して動きます。
リポジトリ管理者は main のルールで PR と最新の検査成功を必須にし、強制 push とブランチ削除を禁止します。
毎時の調査から修正 PR 作成までは Antigravity が担当します。未処理の修正 PR があれば次の修正を見送ります。
Codex は依頼があったときにレビュー・テスト・修正を行い、統合の依頼を受けてマージと公開確認を行います。
Codex の定期点検と自動マージは行いません。
共通ルールは [AGENTS.md](AGENTS.md)、修正担当の手順は [GEMINI.md](GEMINI.md) を参照してください。

## ブラウザ版 Gemini に手動でレビューを依頼する場合

1. Codex に実装を依頼し、「Gemini レビュー用のファイルも作って」と伝えます。
2. [Gemini](https://gemini.google.com/) の新しいチャットに受け取ったテキストを添付し、「添付の手順でバグを確認し、対象コミットと最小の修正案を返して」と送ります。以前の Canvas のコードは混ぜません。
3. 回答を Codex に貼り、「再現を確認して修正し、テストして」と依頼します。公開する場合は反映先も伝えます。

ブラウザ間の自動同期や API キーは使いません。Codex 向けの手順は [AGENTS.md](AGENTS.md)、Gemini に渡す指示は [GEMINI.md](GEMINI.md) にあります。

### 手元で確認する場合

次の静的検査と抜粋の作成には、Node.js 22 以上と Git があれば追加パッケージは不要です。

```sh
node tools/check.mjs
# 反映前のコミット済み変更を抽出。origin/main は最新にしておく
node tools/handoff.mjs origin/main > ../Gemini-review.txt
# 差分がないときも、指定行を抜き出してレビュー可能（v3467.0 の例）
node tools/handoff.mjs HEAD 7539-7544 10021-10021 10167-10203 > ../Gemini-slots.txt
```

検査対象は現行 HTML 2ファイルの一致とインライン JS の構文です。引き継ぎには指定した基準との共通祖先から HEAD までの index.html の差分と、指定した行だけを含めます。生成ファイルは共有前に内容を確認してください。
