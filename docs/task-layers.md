# タスク定義のレイヤー構造

タスク定義は 2 層に分かれています。

- ミラーリングレイヤー（`src/data/upstreamTasks.json`）: upstream の `script.js` を `pnpm extract` でそのまま抽出した無加工の成果物です。id・粒度とも upstream に追従します。
- プロジェクトレイヤー（`src/data/projectTasks.ts`）: ミラーリングレイヤーの id（`upstreamIds`）をプロジェクト id へ再マッピングする層です。本家の分割粒度がゲームの実態と合わない場合、ここで複数の upstream タスクを 1 件に統合したり、逆に分割したりできます。アプリの他のレイヤー（進捗・taskOrder・hiddenTaskIds など）は upstream id ではなくプロジェクト id を参照します。

アプリが実際に使う `Task[]`（`DAILY_TASKS` / `WEEKLY_TASKS`）は `src/data/projectTasksResolver.ts` の `resolveProjectTasks()` がプロジェクトレイヤー単独から組み立てます。ミラーリングレイヤーとの突き合わせ（`upstreamIds` の参照整合性・category 一致など）は本番実行時には行われず、テスト専用の検証です（詳細は後述）。

## 独自タスク（upstream に存在しないタスク）

`projectTasks.ts` のエントリは `upstreamIds` を空配列にすることで、upstream 側に対応するタスクを持たない「プロジェクト独自タスク」（例: 日本版のみに存在するタスク）として定義できます。

独自タスクのエントリでは、upstream から値を導出できないため以下 6 フィールドすべての明示指定が必須です。

- `label`
- `color`
- `maxProgress`
- `optional`
- `category`（`'daily' | 'weekly'`）: このエントリを daily/weekly のどちらに分類するかを指定します。upstream 由来タスクのように `upstreamIds` から解決できないため、独自タスクでは明示が必須です。

- `resetCycle`（`'daily' | 'weekly'`）: 進捗をリセットする周期を指定します。

`category` という名前は既存の `TaskCategory` 型（`src/data/taskLookup.ts`）の語彙に合わせたものです。

## リセット周期

`category` は表示の区分、`resetCycle` はリセットの周期です。現状は全エントリで同じ値です。

- 保存データは進捗ごとに書き込んだ時刻（`checkedAt`）だけを持ち、周期の種類を含みません。`checkedAt` が、そのタスクの `resetCycle` の現在の周期の始まりより前になった進捗を消します。
- 旧形式（`resetState`）のデータは読み込み・インポート時に `checkedAt` へ移行します。移行後のデータを旧版で開くと、リセットが一度だけ飛ぶことがあります。

## 曜日限定タスク

実施できる曜日が限られるタスクは `availableWeekdays`（0=日 … 6=土）を指定する。曜日は日次リセット（JST 5:00）で切り替わり、対象外の日は行を表示せず集計にも含めない。表示設定の一覧には曜日に関係なく表示する。

## 回帰レイドの統合表示

S1〜S3 の回帰レイドは、個別の 3 行（`s1_raid` / `s2_raid` / `s3_raid`）と統合した 1 行（`regression_raid`）の両方をプロジェクトタスクとして定義し、設定（`isRegressionRaidMerged`、既定は個別）で選んだ側だけを表示する。

- 出さない側の id は `src/domain/unavailableTasks.ts` が返し、表示・集計・表示設定の一覧から除く。保存データの `hiddenTaskIds` には書き込まない。
- 進捗は id ごとに別々に持ち、切り替えても引き継がない。

## 全フィールド明示必須（フォールバックなし）

`projectTasks.ts` は `label` / `color` / `maxProgress` / `optional` / `category` / `resetCycle` の source of truth であり、すべてのエントリ（upstream 由来・独自タスクの両方）でこの 6 フィールド全てを明示指定します。`upstreamIds` が非空のエントリでも、本家と同じ値を使う場合は upstream 側の値をコピーして書きます。

resolver（`projectTasksResolver.ts`）はフォールバック計算を一切行いません。Task の構築は `projectTasks.ts` の明示値をそのまま使う一本の処理で、独自タスク/upstream 由来タスクで分岐しません。ミラーリングレイヤー（`upstreamTasks.json`）は値のフォールバック元ではなく、参照整合性（`upstreamIds` の実在確認）とカテゴリ一致（後述）の検証専用です。この検証は `resolveProjectTasks()` には含まれず、`projectTasks.test.ts` が `validateProjectTaskDefinitions()` を呼び出すことでテスト時にのみ実行されます。

本家の変更（ラベル文言の調整や `maxProgress` の変化など）にアプリの表示が自動で追従することは意図していません。アプリの表示は `projectTasks.ts` に明示された値のみで決まり、upstream 側の更新を取り込むかどうかは `projectTasks.ts` を編集する側が都度判断します。

## category 一致検証

`upstreamIds` が非空のエントリについて、明示された `category` は `upstreamIds` から解決されるカテゴリ（daily/weekly）と一致している必要があります。不一致の場合は検証エラーになります。ただし、`availableWeekdays` を持つエントリは、upstream が weekly のタスクを `category: 'daily'` にできます。

`upstreamIds` に存在しない id（upstream に実在しない id）が含まれる要素は、一致判定から除外されます。存在しない upstreamId の検出は resolver 側の参照整合性チェック（後述）の責務であり、category 一致検証では「不一致」として誤検出しません。

## resolver / スキーマが強制する不変条件

`src/data/projectTaskSchema.ts` と `src/data/projectTasksResolver.ts` は以下を強制しています。検証はランタイム（モジュール初期化時）では実行されず、`src/data/projectTasks.test.ts` が実データ（`PROJECT_TASKS` / `EXCLUDED_UPSTREAM_IDS` / `upstreamTasks.json`）に対して該当関数（`validateProjectTaskDefinitions` / `findExcludedIdsOverlappingProjectTasks` / `findNonexistentExcludedUpstreamIds` / `findUnmappedUpstreamIds`）を呼び出すことで検証され、違反時はテストが失敗します。

- プロジェクト id の一意性: `projectTasks.ts` 内で id が重複していないこと。プロジェクト id は upstream の `daily_` / `weekly_` プレフィックスを持たないため、daily/weekly 間の衝突は id 体系ではなくこの重複検査のみが担保している。将来 upstream 側に id が追加され既存のプロジェクト id と衝突した場合は、この検査がテスト失敗として検出する（手動での識別子の付け替えが必要になる）。
- daily/weekly を跨いだ統合の禁止: 1 つのプロジェクトタスクの `upstreamIds` が daily と weekly の両方のカテゴリにまたがっていないこと。
- category 一致検証: `upstreamIds` が非空のエントリの `category` は、`upstreamIds` から解決されるカテゴリと一致していること（前節参照）。
- 参照整合性: `projectTasks.ts` の `upstreamIds` が指す id は `upstreamTasks.json` に実在すること。この検証は `validateProjectTaskDefinitions()` の冒頭・スキーマ検証より前に行われるため、参照整合性違反と category 不一致の両方に該当するエントリでは参照整合性エラーが先に報告される。
- 未マッピング検出: `upstreamTasks.json` に存在する id が `projectTasks.ts` のどのエントリからも参照されておらず、かつ `EXCLUDED_UPSTREAM_IDS`（`projectTasks.ts`）にも含まれていない場合、テストが失敗する。
- 除外機構: `EXCLUDED_UPSTREAM_IDS` は「プロジェクトタスクとして意図的に出さない」upstream id の集合。未マッピング検出の対象から除外される。`EXCLUDED_UPSTREAM_IDS` の id が `projectTasks.ts` の何らかの `upstreamIds` と重複している場合、および `EXCLUDED_UPSTREAM_IDS` の id が `upstreamTasks.json` に実在しない場合は、それぞれテストが失敗する。
- 独自タスクの必須フィールド: `upstreamIds` が空のエントリは `label` / `color` / `maxProgress` / `optional` / `category` / `resetCycle` の 6 フィールドすべての明示指定が必須。いずれか欠けている場合は検証エラー（テスト失敗）になる。
