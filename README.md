# Random Evolution Shogi (#RanEvoShogi)

敵陣3段で成ると王以外の全9駒種（歩・香・桂・銀・金・角・飛・馬・竜）からランダムに進化する、単一HTML完結型のブラウザ将棋ゲームです。

## 現行バージョン
- **Latest**: `v3467.0` (`index.html` / `random_evolution_shogi_ranevoshogi_v3467_0.html` — 6,478,826 B / 65,512 lines)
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

## Codex とブラウザ版 Gemini で開発する

1. Codex に実装を依頼し、「Gemini レビュー用のファイルも作って」と伝えます。
2. [Gemini](https://gemini.google.com/) の新しいチャットに受け取ったテキストを添付し、「添付の手順でバグを確認し、対象コミットと最小の修正案を返して」と送ります。以前の Canvas のコードは混ぜません。
3. 回答を Codex に貼り、「再現を確認して修正し、テストして」と依頼します。公開する場合は反映先も伝えます。

ブラウザ間の自動同期や API キーは使いません。Codex 向けの手順は [AGENTS.md](AGENTS.md)、Gemini に渡す指示は [GEMINI.md](GEMINI.md) にあります。

### 手元で確認する場合

Node.js 22 以上と Git があれば追加パッケージは不要です。

```sh
node tools/check.mjs
# 反映前のコミット済み変更を抽出。origin/main は最新にしておく
node tools/handoff.mjs origin/main > ../Gemini-review.txt
# 差分がないときも、指定行を抜き出してレビュー可能（v3467.0 の例）
node tools/handoff.mjs HEAD 7539-7544 10021-10021 10167-10203 > ../Gemini-slots.txt
```

検査対象は現行 HTML 2ファイルの一致とインライン JS の構文です。引き継ぎには指定した基準との共通祖先から HEAD までの index.html の差分と、指定した行だけを含めます。生成ファイルは共有前に内容を確認してください。
