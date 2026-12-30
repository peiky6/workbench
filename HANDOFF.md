# 祈·自律工作台 — 交接手册

> 供外部工具 / 协作者 / 手机云端任务修改本工作台时参考。
> 最新线上版本：**APP_VERSION `2026-12-30e` / SW `qi-workbench-v141`**（GitHub Pages，仓库 `peiky6/workbench`，分支 `main`，本次提交：`睡眠时长改为时分输入并以分钟存储与展示`）。
> ⚠️ 本文档于 2026-11-17 按线上 `origin/main` 与本地实测全量重写。行号随版本漂移，检索请优先用函数名。改完请同步更新本手册顶部版本号。

## 1. 项目定位
- 个人自律 PWA（纯静态单页，无后端）：整合雅思 / 减脂 / AI 知识 / 每日阅读 / 产出池 / 笔记问答 / 求职面试等模块。数据留在自己手里（`localStorage` + 可选 Gist 加密同步）。
- 线上地址：`https://peiky6.github.io/workbench/`
- 本地源码（当前工作副本，已对齐 `origin/main`）：`E:/workbuddy-data/project-workbench/`
- 手机云端改码：全程走 GitHub clone → 改 → push，云端沙箱**看不到本地路径**。完整流程见项目资产 `MOBILE-WORKFLOW.md`。

## 2. 技术栈与架构
- 核心逻辑在 `index.html`（478,549 字节）；**内置 AI 笔记外置为 `data-notes.js`（255,119 字节）**，通过 `<script src="data-notes.js"></script>` 注入全局 `BUILTIN_NOTES`——无构建多文件方案，**不是 fetch**。
- PWA：`manifest.webmanifest` + `sw.js`（2,731 字节；离线缓存，导航网络优先、失败回退缓存；预缓存含 `index.html` / `data-notes.js` / 图标 / manifest）。
- 持久化：主存键 `qi_workbench_v2`；凭证独立键 `qi_wb_creds` + IndexedDB 密文副本 `qi_history/creds`（设备密钥 `qi_wb_dk`）；可选 Gist 云同步（AES ENC2，Gist 1MB 截断自愈）。
- CSP：`form-action 'none'` 已补；`script-src`/`style-src` 保留 `unsafe-inline`（本期刻意不收紧，避免白屏）。
- ⚠️ **拆分警告**：用户明确**不引入打包工具**。允许「无构建 `<script src>` 多文件」或外置静态数据，不能上 Vite 等。

## 3. 文件结构
```
workbench/
├── index.html            # 核心逻辑（490,941 字节，改这里）
├── data-notes.js         # 内置 AI 笔记（255,119 字节），<script src> 注入 BUILTIN_NOTES
├── sw.js                 # Service Worker，仅做版本/缓存控制（2,731 字节）
├── manifest.webmanifest  # PWA 清单
├── smoke.cjs             # 固化冒烟测试（206,701 字节，node 跑，改完必跑，当前 776 项断言）
├── icon.svg / *.png      # 图标（含 maskable）
├── .nojekyll             # 禁用 Jekyll
├── README.md / README-en.md / START.md / Experience.md / Preferences.md / HANDOFF.md / schema.md
├── ai-terms-feed-2026-08-17.json  # 周更术语 feed 本地副本（真源在 Gist）
├── 1-input/ 2-agent-room/ 3-build/ 4-test/   # 治理目录（见 schema.md）
└── supabase_setup.js     # 保留文件，但 Supabase 死代码已清理
```

## 4. 部署 / 发布
- GitHub Pages 从 `origin/main` 发布，`git push` 即自动上线。
- 本机 remote 是 SSH（`ssh://git@ssh.github.com:443/peiky6/workbench.git`），本机可推送。
- **手机云端沙箱没有本机 SSH key**：云端改码须用 HTTPS + fine-grained PAT（仅给 `workbench` 仓库 Contents 写权限，短期有效，用完撤销）。PAT 在任务对话里单独提供，禁止写进公开仓库或提交历史。
- 每次改完 `index.html` / `data-notes.js` / `sw.js` 必须：
  1. **动手前先 `git fetch` + 核验 `origin/main` 与基线一致（见 §10 第 0 条强制门禁），网络异常就停**；
  2. 递增 `sw.js` 的 `const CACHE`（当前 `qi-workbench-v141`，否则用户看不到更新）；
  3. 递增 `index.html` 的 `APP_VERSION`（当前 `2026-12-30e`，格式 `YYYY-MM-DD[a-z]`）；
  4. 跑 `node smoke.cjs` 全绿（当前 776 项）再推；
  5. 更新本手册顶部版本号。

## 5. 测试
- `node smoke.cjs`：抽取 `<script>` + `data-notes.js` 跑 `node --check` + 关键函数/常量/行为级判定 + 静态锁。**当前 776 项断言，全绿才准推。**
- 版本号断言已解耦：`APP_VERSION` 走格式校验、`SW 缓存名` 走「≥ 历史基线」floor 检查，部署时无需改断言（升缓存时把 `MIN_SW` 同步调高即可继续防「忘了升缓存」，当前 `MIN_SW=141`；另有 P4 静态锁硬编码当前版本号 `2026-12-30e` / `qi-workbench-v141`，发版时随这两处同步改）。
- 单文件无构建兜底，一个语法错误整页白屏，靠 smoke 兜底。

## 6. 数据模型与关键约定
- 状态键、同步机制（Gist AES ENC2）、术语库版本等以代码为准；行号随漂移，检索用函数名（`renderXxx` / `openXxx` / `seedNotes` / `save` / `persistSafe`）。
- **内置笔记（`BUILTIN_NOTES`）不上传云端**——云端只存用户数据，避免大文件超 Gist 截断线。
- **凭证三层加固（v2026-11-16a）**：①写空保护（三项清空不抹已有凭证、回灌内存）；②IndexedDB AES-GCM 密文冗余副本 + 设备密钥；③启动自愈恢复（独立键为空时从副本解密恢复）。主存 / 云端载荷 / 导出备份 / 快照 / 回滚备份均零凭证明文。
- **自定义条目基准模型（v2026-11-18b，v18c 加固）**：`customFoods` / `customExercises` 条目统一为 `{n, k, u}`——`k` 是**每基准单位**热量（食物 `u:'100g'|'100ml'` → k=每100克/毫升；运动 `u:'分钟'` → k=每分钟），名字只存纯名、不带数字单位。`parseCustomUnit` 从「腰果42g / 椭圆机42分钟」剥离数字单位，`migrateCustomEntries` 在 load 链**及 mergeState（拉取/导入/快照恢复三出口共用）**幂等迁移老脏条目（只改联想库、**不动 `modules.mana.records` 历史流水**；`amount<=0` 的非法条目跳过、不产生 `null`）。自由输入由 `matchFood` / `matchExercise` 按基准换算；显式热量写法（`蛋白粉 120` / `椭圆机 250大卡`）优先级最高。**v18c 解析防御**：库内残留脏条目（如「腰果42g」与「腰果」共存）时输入整串按记录热量记 1 份、绝不乘数字；按克/毫升换算返回 `shownAmt` 供预览显示实际数量（腰果50g→50g，不再 ×0.5）；负号、中文量词、按克食物的整数份数均做钳制。**v18d（11-26c 重放）运动默认时长后置**：内置 MET 运动与自定义按分钟运动（`u:'分钟'`）无时长时才默认 30 分钟并打 `estMin:true` 标记，渲染/预览显示「默认 30 分钟 按体重估算」；**按次固定的自定义运动（`u:''`，如热身/盆底肌/腹压友好版）只记热量、`min=0`，绝不假补 30 分钟**。历史流水不迁移（用户既有记录保持原样），标记只写入新记录。

- **生病记录（v2026-12-16a）**：独立事件型页面 `sick`（侧边栏🤒，不进 `MODULES`，不参与每日待办/提醒/打卡率）。数据存顶层 `state.sickRecords[]`，条目 `{id, ds, name, level:'轻|中|重', meds, end, note, ts}`——`end` 空=进行中，`sickDays` 含首尾算持续天数，`sickStats` 给累计/本月/未痊愈/平均天数。`saveSick`/`deleteSick` 即点即存带 ts；`load` 缺字段兜底空数组；`mergeState` 按 id 并集 + ts last-write-wins（已登记进 `MERGE_EXPLICIT`）；设置页 CSV 分支 `mod==='sick'`。自由文本走 `escapeHtml`。
- **面试状态口径统一（v2026-12-16a）**：新增 `ivState(iv,td)` 作为唯一状态判定，返回 `cancelled/done/overdue/today/upcoming`——`date<今天 且非终态` 判为 `overdue`（徽章「已过期 · 待确认」、class `overdue`），修复此前过期记录徽章仍显示「待面试」且拿不到「标记完成」按钮的 bug。`ivStatusBadge`/`ivCardClass`/`interviewCardHtml` 均改调 `ivState`，终态优先于日期。过期卡片保持 3 按钮：编辑 / 标记完成 / 删除（去掉取消）；未过期卡与终态卡按钮不变。
- **运动打卡与补记（v2026-12-26a）**：12-25b 已删除训练计划卡片与训练完成/不训练按钮，本版在体重管理「🏃 运动」卡片新增「训练打卡（标记今日有运动）」与「🗓️ 补记运动打卡」入口，面向居家锻炼统计，**与历史训练打卡合并写入既有 `trainDone`**（零新字段、零迁移，`mergeState` 沿用日期 `ts` LWW）。新增 `trainDoneOf(r)` / `setTrainDoneOn(ds,on)`（拒绝未来日期）/ `openExMakeup` / `doExMakeup` / `doExBatch` / `batchExDone(sv,ev)`（批量仅 ≤ 昨天、只补未打卡、不覆盖已有）；`toggleTrainDone` 改转调指定日期版、toast 改为运动打卡语义且不再 `delete t.dietMode`（消除对早餐套用方案的副作用）。「训练打卡周视图」图例改为绿=当天有运动（含居家锻炼与历史训练打卡）；`mana-train` / `mana-exercise` CSV 表头「训练完成」统一为「有运动/训练打卡」，零列数变化、仅打卡无明细日仍可导出。smoke 711→717（T34 行为级 + 静态断言），SW v134→v135，MIN_SW 135。

## 7. 本周功能变更（2026-11-03 ~ 12-26，按时间）
| 日期 | 版本 | 变更摘要 |
|---|---|---|
| 11-03 | 11-03a | 按饮食指南&训练计划更新体重模块（工作日 1760kcal/101g + 每周课表） |
| 11-11 | 11-11a | 备份脱敏+真实下载、AI 持续复习闭环、清理 Supabase 死代码 |
| 11-11 | 11-11b | 修复 AI 知识模块点击打不开（`aiLayerProgressHtml` 漏声明 `all`） |
| 11-11 | 11-11c | P0 数据可信链修复 |
| 11-11 | 11-11d | P1 错误边界 + CSP + 移除公共代理 + 发布脚本 |
| 11-12 | 11-12a/b | AI 本轮遍数分层轮次 + 配置持久化 + 移除每日自测；进度卡精简为轮次口径 |
| 11-12 | 11-12c/d | 首页精简为行动区+数据速览；体重页重排为录入区+数据回顾区，移除阿福导入与冗余体重口径，月报新增体脂率 |
| 11-13 | 11-13a/b | 安全 P1 落盘副本脱敏 + 内置笔记数据格式化；P2 凭证拆键 + 老设备静默迁移，全落盘出口零凭证 |
| 11-16 | 11-16a | P4 凭证持久化三层加固（写空保护 / 密文冗余 / 启动自愈，SW v107） |
| 11-17 | 11-17a | 清理全部 16+8 饮食文案（代码 4 处 + 三份文档 6 处），SW v108；文档同步规则确立 |
| 11-18 | 11-18a | 修复饮食录入：食物名带重量/容积单位（如 50g 鸡胸肉）不再被当份数乘（曾 133×50=6650 kcal）；按食物库基准（100g/250ml/30g）换算，对不上按 1 份记；smoke 新增 9 条 T19 回归断言（522→531），SW v109 |
| 11-18 | 11-18b | 自定义食物/运动「名字+基准」归一化：自定义录入把「腰果42g+250 / 椭圆机42分钟+250」存为纯名字+基准（595kcal/100g / 5.95kcal/分钟），再输入自动换算、不再 250×42；`migrateCustomEntries` 幂等迁移老脏条目（只改联想库、不动历史流水）；smoke 新增 8 条 T20 断言（531→539），SW v110 |
| 11-18 | 11-18c | 解析防御与边界加固：库内残留脏条目（腰果42g+腰果共存）输入整串按记录热量记 1 份、杜绝 250×42=10500；显式热量混写优先（腰果42g300kcal→300）；按克/毫升换算显示实际数量（腰果50g→50g·298 而非 ×0.5）；负号/中文量词/按克整数份数钳制；迁移跳过 amount<=0 非法条目避免 null；迁移收口 mergeState（拉取/导入/恢复）；smoke 新增 10 条 T21 断言（539→549），SW v111 |
| 11-24 | 11-24a | 晚餐正经饭打卡与暴食干预模块：体重页饮食卡片区新增打卡（三态 dinnerOk：未填/✓/✗，取消勾选回未填不落 false；晚型 nightType 日常/独处/赶路/情绪；备注 nightNote ≤50 字），即点即存带 ts、last-write-wins 同步删除；提示区分「今晚这顿」+「防今晚爆食·配套2条」按晚型分层；「体重趋势与能量收支」下方新增统计卡（本周达标率分母=已填天数、达标/未达标日均热量交叉对比复用 kcalIntakeOf 近30天、最长连续未达标）；历史无字段记录一律按未填不计分母；smoke 新增 15 条 T22 断言（549→564），SW v112 |
| 11-24 | 11-24b | 三选一菜单与放纵额度（settings 存配置、不同步，单端用）：打卡卡内新增「本周晚餐三选一」（nightMenu[3] 周日定好、dinnerPlan 每日单选再点取消、超7天提示「上周的菜单」不自动清空）与「本周放纵额度」（freeMealWeek/Used/Date，用掉即当天 freeMeal=true，本周内可撤销且两字段一起回退、跨周自动重置，用完置灰无警示）；新增 ISO 周号 isoWeekId。v1 统计卡下方新增「放纵额度·统计」三项（每周使用次数近4周、放纵日vs普通日热量差近30天、放纵后3天 D+1~D+3，复用 kcalIntakeOf 跳过无热量日）；菜单名 escapeHtml 防注入；smoke 新增 19 条 T23 断言（564→583），SW v113 |
| 11-26 | 11-26a | 训练计划按「乐刻训练打卡.md」2026-11-25 版更新：7 天全量重写——周一下肢力量、周二上肢拉（去操课加推胸、坡度走 25-30 分钟）、周三操课含没课改下肢备选、周四有氧（坡度走30-35）、周五上肢拉加蝴蝶机热身、周六四选一、周日操课优先核心雕塑；每天先动态热身5分→正式组→坡度走→腹压友好版9分→盆底肌5分→站立拉伸10分。新增 TRAIN_RULES 三组规则（通用8+每天必做6+每周核对5）折叠区默认收起；打卡/跳过/批量补卡/饮食判定零改动。MET 表补新动作留下一轮；smoke 新增 14 条 T24 断言（583→597），SW v114 |
| 11-26 | 11-26b | 运动库 EXERCISES 补训练计划里的 5 个单动作：坐姿弯举机 3.5 / 髋外展机 3.5 / 弹力带肩绕环 3 / 招财猫 3 / 站立拉伸 2.5（MET 与 TRAIN_PLAN 同项一致）；「动态热身」是组合串不入库。suggestExercise 模糊匹配与 exKcal 零改动、新项自动可联想可算消耗。smoke 新增 5 条 T25 断言（597→602），SW v115 |
| 11-26 | 11-26c | **事故恢复 + v18d 重放**：云端沙箱跨天沿用旧副本（停 11-18c），未核验基线即用 API 推送，把上午 11-24a/b、11-26a/b 四个提交覆盖——本版以 `5fe9510`(11-26b) 为基线完整恢复全部功能（晚餐打卡/三选一放纵额度/乐刻训练计划/5 个新动作），再重放运动默认时长备注（按次固定不补 30、内置默认 30 打 estMin、备注「默认 30 分钟 按体重估算」）；新增 §10 第 0 条推送前强制门禁并更正「API 脚本已内置比对」的错误描述；smoke 新增 5 条 T26 断言（602→607），SW v116 |
| 12-02 | 12-02a | **晚餐统计口径 + 沉淀 + 导出 + 补记**：①`calcDinnerStats` 本周达标率分母由「已填天数」改为「本周已过自然天数（周一至今天）」，未填按未达标计；近 30 天日均热量/最长连续未达标口径不变；统计卡副标题改「周一至今」，去掉空态卡改为始终显示 `0/N·0%`。②`nightNote` 写入产出池（`src:'dinner'`、`outputUpsert`，清空同步移除），新增 `migrateDinnerNotesToOutputs` 跟随 load + mergeState 两处幂等迁移；产出池来源映射加「🍚 晚餐正经饭」。③设置页 CSV 新增 `mana-dinner`（日期/ISO周/状态/晚型/三选一/原因/放纵餐，无关日期不导出）。④补历史：新增 `manaDay`/`setDinnerOkOn`/`setNightNoteOn`/`batchDinnerOk`（拒绝未来日期，批量只补未填、已标 ✓/✗ 不覆盖），卡片加「补记历史」入口复用 sheet 弹层（单日补 + 区间批量补 ✓）。今日 toggle 函数改为转调指定日期版，交互零变化。smoke 新增 9 条断言（607→616），SW v117 |
| 12-02 | 12-02b | **批量补记提示修复**：`batchDinnerOk` 在合法区间但全部日期已填（n=0）时 toast「这些日期都已填过，无需补记」，消除「点了没反应」的困惑；校验失败分支（日期缺失/格式错/起止颠倒/越过今天）各自已有 toast，不重复提示。smoke 新增 1 条断言（616→617），SW v118 |
| 12-02 | 12-02c | **饮食指南按 12-02 一页版重写**：`DIET_GUIDE` 全量替换——训练日 ≈1830/蛋白92g、休息日取消下午加餐 ≈1620/蛋白72g；晚餐动线只写「正常吃，主食 2/3、汤不喝、肉全份」不列菜名；热量统一按「摄入别低于 1300」（不写 1400）。删 `rotation`/`applyGuideMeal`/`applyGuideAll`/timeline 的 `foods`，新增 `dinnerMenu`(4项)/`palm`/`dinnerMenuTip`；折叠区收敛为三个（晚餐点单对照/4掌心蛋白/目标与红线），删轮换菜单。饮食模块套用按钮仅早餐/加餐显示，午/晚自己登记，手动输入+自定义热量四餐全保留。smoke 616→622（旧断言改新版 + 6 条），SW v119 |
| 12-02 | 12-02d | **加餐改瑞幸 + 午晚分口径**：加餐固定「瑞幸咖啡 1 杯（200 大卡内）+ 2 个鸡蛋」，休息日只喝咖啡不加蛋（仍有加餐行、晚餐 16:30）；午餐维持「主食 2/3」、仅晚餐改「饭面 1/2」且热量 600→500；合计训练日 1800/88–94g、休息日 1660/74–80g；点单对照改「饭减半，肉正常」+ 490/490/470/550。饮食模块加餐套用按钮去掉、仅早餐保留，手动登记四餐全保留。smoke 622→624，SW v120 |
| 12-03 | 12-02e | **早餐套用只写固定两项**：`dietTrain` / `dietRest` 的 breakfast 数组删掉 `全麦面包`（180/235），套用点击后只登记 `2煮蛋 140` + `牛奶咖啡 120`（合计 260kcal）；馒头 / 全麦面包由用户自行登记，已登记主食不被覆盖或删除；按钮 title 改「套用早餐：2煮蛋 + 牛奶咖啡（主食请自行登记）」，toast 与交互不变；命名保留 `2煮蛋` 不改名（避免历史记录重复），无数据迁移。饮食指南文案、FOODS 库、其余三餐零改动。smoke 624→626，SW v121 |
| 12-03 | 12-03a | **饮食指南同步 12-03 两档餐桌版**：`DIET_GUIDE` 全量文案更新、结构不动——训练日 ≈1760–1800/≈101g、休息日 ≈1520–1560/≈90g；午餐 600→550（饭半份、肉全份）、加餐训练 340（瑞幸+2蛋表述保留）/休息 100（黑咖+1 水煮蛋）、晚餐两档 480–520（训练半碗饭肉少30g、休息多肉不上主食）；休息日晚餐 16:30→19:00；点单提示分训练/休息两句；掌心蛋白改两档口径；meta 写入 60.1kg（12/03 晨）与分档原因（BMR1295→休息日 TDEE≈1750）。三个折叠区、weekend 块、点单四行数值、早餐套用数据零改动。smoke 626→628，SW v122 |
| 12-03 | 12-03b | **晚餐两档合并（文档 15:58 微调）**：两档合计改单值 ≈1770/≈101g、≈1530/≈90g；晚餐不再分档，训练日与休息日同为 19:00 · ≈490 ·「饭减半、肉正常（照点单对照），汤不喝」；note 改「两档只有加餐不同」，点单提示收回单句「饭减半，肉正常」；掌心蛋白晚间口径 1+→1，1 掌心补「一个掌心大小、约 1cm 厚」与「不够添半个掌心，不用秤」。早餐 / 午餐 / 加餐文案与热量、19:00 时间、点单四行数值、三个折叠区、weekend 块、早餐套用数据零改动。smoke 628→629，SW v123 |
| 12-04 | 12-04c | **雅思补打卡 + parts 映射 + CSV 四科列 + 精简菜单**（补记，基线提交 `0419769`）：新增雅思历史补打卡（`openIeltsMakeup` / `batchIeltsMakeup`，只补≤昨天），按 `IELTS_MENU[].tag` 同步写 `parts` 四科；修 `r.done` 与 menu 口径分叉（新增 `migrateIeltsDoneFlags` 在 load + mergeState 幂等重算）；CSV 导出听/说/读/写四科列、菜单项映射中文名并区分分配/已打卡。本版实测 smoke 653 项、SW v126（此前文档停在 12-03b/v123，本次据云端 HEAD 补齐；具体断言增量未在旧记录留痕） |
| 12-16 | 12-16a | **新增生病记录模块 + 修复过期面试状态口径**：①生病记录独立页 `sick`（侧边栏🤒，不进 `MODULES`）：顶层 `sickRecords[]` 条目 `{id,ds,name,level,meds,end,note,ts}`，`sickStats` 四项统计、`sickDays` 含首尾算持续天数，新增/编辑/删除即点即存带 ts，日期校验（不晚于今天、痊愈日不早于生病日），XSS 转义，`load` 兜底 + `mergeState` 按 id/ts LWW（`MERGE_EXPLICIT` 登记），设置页 CSV 分支 `sick`；②修复面试「时间过了仍显示待面试、无标记完成按钮」：`ivState` 统一状态判定（过期→overdue，终态优先），`ivStatusBadge`/`ivCardClass`/`interviewCardHtml` 改调之，过期卡徽章「已过期 · 待确认」+ 保留 3 按钮（编辑/标记完成/删除，去掉取消），未过期与终态卡零回归；新增 2 条 overdue CSS。smoke 653→688（+35：T27 面试13条 + T28 生病14条 + 静态断言与 P4 版本锁），SW v126→v127，MIN_SW 123→127 |
| 12-26 | 12-26a | **运动模块新增训练打卡与补记（居家锻炼，与历史训练打卡合并）**：「🏃 运动」卡片新增「训练打卡（标记今日有运动）」与「🗓️ 补记运动打卡」（单日补/撤销 + 区间批量补，拒绝未来日期、只补未打卡），统一写既有 `trainDone` 字段，与 12-25b 精简前的历史训练打卡合并统计；`toggleTrainDone` 转调 `setTrainDoneOn` 且不再清 `dietMode`；「训练打卡周视图」图例改为合并口径；`mana-train` / `mana-exercise` CSV 列名统一为「有运动/训练打卡」（零列数变化，仅打卡无明细日可导出）。smoke 711→717（T34 行为级 5 条 + 入口静态 1 条），SW v134→v135，MIN_SW 135。期间 12-25a~e（云端 HEAD `c236f24`）：训练计划/饮食指南/晚餐统计精简、放纵额度补原因与 CSV 存档、AI 每日补位与补打卡 |
| 12-30 | 12-30a | **每月统计扩展 + 睡眠录入 + 中文数字菜名修复**：①体重月报对齐体脂率卡（月初/月末/本月变化/目标体重/最高·最低及日期/目标进度，`weightMonthSeries(ym)`）；②月报新增「🏃 运动与作息」（运动次数 `trainDone` 天数、平均睡眠时长、超 1 点入睡 `01:00–05:59`）与「🍽️ 饮食摄入」（日均摄入量、超 3000 大卡次数、放纵次数与放纵日日均摄入），复用 `calcMonthlyExtra(ym)` 单次遍历，无记录日跳过不按 0；③今日身体指标新增 `sleepDur` / `sleepTime`（`saveBody` 校验 0–24 与 `HH:MM`，空值删除，不触发 `t.done`），历史回顾与 `mana-weight` CSV 同步追加两列；④修复 `matchFood` 兜底 `parseQty(text)` 把菜名汉字数字当份数（「五花肉炒包菜」300 → ×5=1500），改为 `parseQty(rest)`。零新顶层字段、零迁移，mergeState 沿用日期 ts LWW。smoke 717→737，SW v136→v137，MIN_SW 137 |
| 12-30 | 12-30b | **每月统计 · 阅读页数各书目隐藏此前已读完的书**：新增 `booksFinishedBeforeMonth(ym)`，取 `readingFinished`（已读书架）与 `readingBooks` 中 `finished===true` 的 `finishedDate`（`YYYY-MM-DD`）并集，年月严格小于所选 `ym` 的书从「📚 各书目」明细中隐藏（如《深奥的简洁》2026-10-30、《生活的代价》2026-11-27 在 12 月报隐藏；读完当月仍显示），有隐藏时显示「已隐藏 N 本…」提示；仅过滤明细行，上方月初/月末/本月阅读页数三项汇总沿用 `computeMonthPages` 原口径不变；零新字段、零迁移。当时发现 `submitPageProgress` 每日打卡路径不写 `finishedDate` / `readingFinished`，已于 12-30c 补齐。smoke 737→746（T37 行为级 6 条 + 静态 3 条），SW v137→v138，MIN_SW 138 |
| 12-30 | 12-30c | **每日打卡补完读判定 + 月报汇总与明细同口径**：①新增 `syncBookFinish(b,i)` 统一完读判定（满页写 `finished=true` / `finishedDate=today()` / `readingFinished` 去重，回退则撤销），`submitPageProgress()` 在 `recordReadProgress()` 后逐本调用，数据与 `saveBookProgress()` 对齐；零新顶层字段、零迁移；②完读提示并入既有「阅读打卡成功！」弹窗（新增一行「📚 本次读完《书名》」），无待执行打卡动作时单弹 `readingFinishCelebrate()`，避免双庆祝层叠加，成就由 `readingCheckAch()` 去重；③`computeMonthPages(ym)` 计算 `startV/endV/pages` 前按 `booksFinishedBeforeMonth(ym)` 同步过滤 `start/end`，三项汇总与「各书目」明细同源，返回值新增 `hiddenBookN` 保留「已隐藏 N 本…」提示，避免已读完书的历史存量页数混入本月增量。smoke 746→756（T38 行为级 6 条 + 静态 4 条），SW v138→v139，MIN_SW 139 |
| 12-30 | 12-30d | **体重页新增「😴 睡眠时长周视图（近 4 周）」**：新增 `sleepWeeksHtml(weeks)`，与 `weekGridHtml` 同骨架（周一起始、本周未来日期虚线占位），逐日读 `rec('mana')[ds].sleepDur`，四档着色（`.wcell.sl-low` <6h 橙 / `sl-mid` 6–7h 浅蓝 / `sl-ok` 7–9h 绿 / `sl-long` ≥9h 蓝，均用 CSS 语义变量），格子 `title` 显示日期与小时数，行尾显示该周有效日均，卡顶显示「近 4 周平均 X.X 小时（N 天有记录）· 不足 7 小时 M 天」；非法值（NaN/≤0/>24）与未来日期跳过不按 0，无记录显示空态提示。插在训练打卡周视图之后，零新字段、零迁移、无新增按钮或弹层。smoke 756→763（T39 行为级 4 条 + 静态 3 条），SW v139→v140，MIN_SW 140 |
| 12-30 | 12-30e | **睡眠时长改为「小时+分钟」输入，统一按分钟存储与 `XhY分钟` 展示**：「记录今日身体指标」的单个小数小时框改为 `.sleep-hm` 复合格（`sleepHourInput` 0–24 时 + `sleepMinInput` 0–59 分，仍占 `.bgrid` 一格）；`saveBody()` 校验整数与总分钟 1–1440（允许 24h0m、只填一项、24 时 0 分），写 `t.sleepMin` 整数分钟并清 `t.sleepDur`；新增 `sleepMinOf(r)` 只读兼容旧 `sleepDur`（小时小数，如 6.95→417 分）与 `fmtSleep(min)`（417→`6h57分钟`、420→`7h`、空→`—`）；历史回顾、`calcMonthlyExtra` 月报平均、`sleepWeeksHtml` 周视图（格子 title、周均值、4 周摘要、行尾均值、不足 7 小时按 <420 分）、`mana-weight` CSV（列名「睡眠时长」，值 `6h57分钟`，列数仍 9）全部切至分钟口径，档位阈值等价换算（<360 / <420 / ≤540 / >540）；零迁移、入睡时间与打卡率不变。smoke 763→776（T35/T36/O4 断言迁至分钟口径 + T40 行为级 7 条 + 静态 5 条），SW v140→v141，MIN_SW 141 |

## 8. 用户偏好与约定（长期记忆）
- 身份：IT 软件项目经理，转型 **AI PM**。术语库 / 学习计划 / 书单围绕此。
- 内容取向：AI 资讯要落到「对项目经理有什么用」（交付 / 选型 / 成本 / 合规 / 团队）。
- 日常：乐刻周课表（周六 Zumba）；每日阅读目标 5 分钟。
- 隐私：公开仓库只放**匿名化代码**；用户数据存手机 localStorage + secret Gist（密文）。
- 风格：手机端优先；砍掉花哨无用之物；虚拟激励换现实激励（微信读书领书币）。
- ⚠️ 轻量自动化偏好：不引入改变现有操作路径的重工具；提效方案先评估是否改变用户操作方式。

## 9. 未做 / 暂缓 / 已否决事项追踪表（勿重复提议）

状态定义：**暂缓**＝方向认可但本期不动；**不做**＝用户明确否决；**已否决**＝工程评估负收益；**替代交付**＝换了更轻方案。
本表原存本地 `.workbuddy/memory/MEMORY.md`（gitignore、云端不可见），2026-11-17 并入本手册供本地 + 云端任务共享。

| 事项 | 状态 | 原因（摘要） | 重启 / 触发条件 |
|---|---|---|---|
| Q2 随机盐（ENC3 载荷升级） | 暂缓（11-11/12/13 三次确认） | 载荷格式一变旧设备解不开，须全端同窗口升级；成本风险不匹配 | 用户主动解禁并接受多端升级窗口 |
| APP 化评估（第三方评说明书） | 不做（11-13） | 用户决定不做；旧产物已归档，基于过期版本 | 用户重提时按当时版本重做 |
| PAT 撤销 / 轮换 | 不做（11-13） | 「不撤销，每次重建费劲，不外露即可」；已核验仓库零真实 token | 疑似泄露或用户主动要求 |
| PAT 会话记录清理 | 不做 | 本机 WorkBuddy 数据、不在 git 内，不会 push / 上云 | 用户改变「不外露」定义 |
| CSP 完全收紧（去 unsafe-inline） | 本期不做，另立项目 | 单文件全内联，改 ≥300 处、白屏风险最高；本期仅补 `form-action 'none'` | 单独立项且接受改架构 |
| Q8：170 处内联 style 改 class | 永久取消（P3 v2） | 需新增约 89 个一次性类、样式表变大、视觉回归风险；零安全收益 | 不建议重启 |
| Q9：126 处 onclick 全量改造 | 收窄为 4 处（已完成），其余不做 | 其余拼内部 id / 常量、无注入面；全改白屏风险高收益零 | 不建议重启 |
| D7：明文 localStorage 真加密 | 替代交付，真加密未做 | 用户「操作方式不变、不想重填凭证」；已交付拆键 + 全出口脱敏；**残留：主存与独立键仍明文** | 用户接受风险并主动要求 |
| FR-3「设置页不回填完整值」 | 主动撤销 | 留空＝清凭证，改别的设置会被迫重填；用户「操作方式不变」 | 勿再提出 |
| 静态数据拆分 / 死代码清理 / 打包工具 | 已否决 | 收益递减；单文件无构建是刻意选择 | 勿再提出 |

**第三梯队（原暂缓，2026-12-02 结案，勿再提起）**：
- ①弹性补卡（每月 2 次或微量打卡标灰）→ **已被替代**：训练「批量补训练达成」与晚餐「补记历史（单日 / 区间批量补 ✓）」已覆盖补录用途，不再单独做。
- ②绑定 AI PM 目标的推荐书单 → **不做**（用户 12-02 确认）：书单由用户手动选择编辑（「编辑 Top 3 书籍」），现状即目标形态，不做自动推荐。

移动端云端改码流程见项目资产 `MOBILE-WORKFLOW.md`。

## 10. 踩坑清单（给协作者）
0. 🚨 **【强制门禁｜推送前必做，违反即覆盖线上】**：改码前**和推送前**都要核验 `origin/main` 的实时 SHA：
   ```
   git fetch origin   # 失败要重试，别跳过
   REMOTE=$(curl -s -H "Authorization: token <PAT>" -H "User-Agent: x" https://api.github.com/repos/peiky6/workbench/git/ref/heads/main | python3 -c "import sys,json;print(json.load(sys.stdin)['object']['sha'])")
   [ "$REMOTE" = "$(git rev-parse origin/main)" ] || echo "STOP：本地基线落后，先对齐再改"
   grep "APP_VERSION" index.html && grep "const CACHE" sw.js   # 确认工作区版本 == 远端 HEAD 版本
   ```
   - **11-26 事故**：云端沙箱跨天沿用了旧工作副本（停在 11-18c），没核验就开发 + 走 API 推送，把上午的 4 个提交（11-24a/b、11-26a/b）**静默覆盖**，线上从 v11-26b 倒退到 v18d。所有历史都在、已恢复，但教训是：**拉 → 改 → 推 的顺序不能只写进文档，必须在推送前再核一次**。
   - ⚠️ **API 通道不提供保护**：`deploy-api.cjs` 只用远端 HEAD 当 parent 上传本地文件内容，**没有本地/远端 HEAD 比对**（下方第 8 条旧描述"脚本已内置比对"是错的，已更正）。走 API 时上面的人工核验就是唯一防线。
1. **改完必须升 SW 缓存名 + 跑 smoke.cjs**（当前 v141 / 776 项），否则用户看不到更新。
2. **改前必须先拉最新代码（云端改过之后尤其重要）**——本机不是权威副本，云端任务 push 后本地就是旧的。顺序固定 **拉 → 改 → 推**。
   - 拉取要重试（`git fetch` 本身也会抖）：`for i in 1 2 3 4 5; do git fetch origin && break; sleep 3; done` → `git reset --hard origin/main`。
   - ⚠️ **`git reset --mixed` 只移动 HEAD，不更新工作区**。本地真落后时（云端有新提交），mixed 之后工作区仍是旧文件、`git status` 会显示若干 `M`。此时若接着改并推送，就等于用旧代码覆盖云端。**11-18 实测**：本地落后 3 个提交（云端 18a/b/c），mixed 后 `index.html` 仍停在 `v2026-11-17a`，与 HEAD 差 169 行、`smoke.cjs` 差 155 行。判定：reset 后立刻 `grep APP_VERSION index.html` 和 `grep CACHE sw.js`，与新 HEAD 不符就再补 `git reset --hard origin/main`（本地确有未提交改动时先 `git stash`）。
   - 不拉的后果：① 在旧代码上继续改，SW 缓存名可能与云端撞号（同号 → 手机端不刷新缓存）；② `git push` 会被 `non-fast-forward` **拒绝**（安全）；③ **API 脚本会用本地旧文件静默覆盖云端，无任何自动拦截**——11-26 已实证，必须靠第 0 条门禁人工核验。
   - 仅在「内容一致、只是历史不同」的分叉场景（如 11-16 那次）才可用 `git reset --mixed origin/main` 收尾——**绝不 force push**。
3. **笔记外置已完成**（data-notes.js），别再重复拆 `BUILTIN_NOTES`。
4. **Supabase 死代码已清理**，保留 `supabase_setup.js` 仅为兼容，不要基于旧文档恢复 Supabase 同步链路。
5. **token 传递**：本机 SSH 可推；云端沙箱须 HTTPS + 短期 PAT；PAT/口令禁止写进公开仓库、提交历史或主存。
6. **沙箱内 `raw.githubusercontent.com` 可能不通**，验证走 `api.github.com` 或本地 `node smoke.cjs`。
7. **云端改码无法真机预览 PWA**，最终效果须手机浏览器打开线上地址强制刷新验证。
8. **`github.com` 被阻断时用 Git Data API 推送（11-17 实战验证）**：
   - 症状：`git push` 报 `Connection reset by 20.205.243.160 port 443`；curl `github.com` / `raw.githubusercontent.com` 均 000；SSH 443 重置；换 IP 直连也 TLS 失败（exit 35，TCP 通而 TLS 被掐）。**不是代码或权限问题，别改仓库配置、别强推。**
   - 判定：`curl -s -o /dev/null -w "%{http_code}" -H "Authorization: token <PAT>" -H "User-Agent: x" https://api.github.com/rate_limit` 返回 **200** 即可用备用通道（000 说明 api 也不通，只能等）。
   - 做法：`TOK=<PAT> CMSG="<提交说明>" node 3-build/private/deploy-scripts/deploy-api.cjs <文件1> <文件2> ...`
     走 GET ref → POST blob（内容取 `git show HEAD:file`，保住行尾格式）→ POST tree(base_tree) → POST commit(parent=远端HEAD) → PATCH ref，**N 个文件只产生 1 个提交**。
   - **api 端点自身也会抖动**（实测约半数请求 TLS 被掐，报 `socket disconnected before secure TLS connection`）：脚本已内置最多 10 次指数退避重试，看到 `· 第 N 次失败…后重试` 属正常，**别中断、别误判失败就放弃**。
   - 为什么不用 `deploy.cjs`：它走 Contents API 逐文件提交，N 个文件 = N 个 deploy 提交，正是 11-16 分叉的成因。
   - **跑前自检（11-18 新增）**：脚本会比对本地 HEAD 与远端 HEAD，不一致立即中止并打印对齐命令。这是为了防「本地旧文件静默覆盖云端新版本」——**看到中止就先去拉代码，别绕过、别改检查**。
   - 推完：远端历史被压缩成 1 个提交，本地仍有多提交；此时两边**内容一致、仅历史不同**，`git fetch origin && git reset --hard origin/main` 对齐即可（内容一致，hard 不会丢东西），**绝不 force push**。
   - 脚本与 token 都在 `3-build/private/`（已 gitignore），不要移进公开目录、不要硬编码 token。
