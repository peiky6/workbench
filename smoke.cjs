#!/usr/bin/env node
// 固化冒烟测试：抽取 index.html 与 sw.js 的 JS，做语法校验 + 关键函数/字符串存在性检查。
// 用法：node smoke.cjs   （不依赖任何第三方包，纯 Node 内置）
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const htmlPath = path.join(root, 'index.html');
const swPath = path.join(root, 'sw.js');
const dataNotesPath = path.join(root, 'data-notes.js');

let pass = 0, fail = 0;
function ok(name){ pass++; console.log('  ✅ ' + name); }
function bad(name, detail){ fail++; console.log('  ❌ ' + name + (detail ? '  →  ' + detail : '')); }

// 1) 抽取 index.html 的最后一个 <script> 块并语法校验
function checkScriptSyntax(label, filePath, extract){
  let js;
  try{
    const raw = fs.readFileSync(filePath, 'utf8');
    js = extract ? extract(raw) : raw;
  }catch(e){ bad(label + ' 读取', e.message); return null; }
  const tmp = path.join(root, '.smoke_tmp.js');
  try{ fs.writeFileSync(tmp, js); }catch(e){ bad(label + ' 写临时文件', e.message); return null; }
  try{
    execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
    ok(label + ' 语法校验 (node --check)');
  }catch(e){
    const errText = ((e.stderr || '') + '').trim();
    if(!errText){
      // 环境原因（Windows 沙箱 spawn 偶发 EBUSY / 权限），不是代码语法问题 → 退回同进程编译校验
      try{ new (require('vm').Script)(js, {filename: label}); ok(label + ' 语法校验 (vm.Script 回退)'); }
      catch(ve){ bad(label + ' 语法校验', (ve.message || '').split('\n')[0]); }
    }else{
      bad(label + ' 语法校验', errText.split('\n')[0]);
    }
  }finally{
    try{ fs.unlinkSync(tmp); }catch(_){}
  }
  return js;
}

let htmlJs = checkScriptSyntax('index.html', htmlPath, (raw)=>{
  const m = raw.match(/<script>([\s\S]*?)<\/script>/g) || [];
  return m.length ? m[m.length-1].replace(/^<script>/, '').replace(/<\/script>$/, '') : '';
});
// 校验拆出的内置数据文件，并合并进 htmlJs 以便 token 检查
const dataNotesJs = checkScriptSyntax('data-notes.js', dataNotesPath, null);
if(dataNotesJs) htmlJs = htmlJs + '\n' + dataNotesJs;
checkScriptSyntax('sw.js', swPath);

// 2) 关键函数 / 字符串存在性（防止重构误删）
const required = [
  ['renderHome', '首页渲染'],
  ['todayChecklistItems', '待办清单数据（首页进度共用）'],
  ['togglePlanSeq', '计划打卡'],
  ['togglePlanSkip', '计划跳过'],
  ['planCurrentSeq', '计划进度计算'],
  ['ieltsGoalHtml', '雅思目标露出'],
  ['weekGridHtml', '打卡周视图'],
  ['manaTrendSeries', '体重体脂统一取数'],
  ['APP_VERSION', '版本常量'],
  ['showUpdateBar', 'SW 更新提示'],
  ['PLAN_ANS', '计划参考答案'],
  ['togglePlanCollapse', '计划收起/展开'],
  ['IELTS_MENU', '雅思菜单数据'],
  ['ieltsMenuPick', '雅思点菜'],
  ['showBarTip', '图表柱子点击数值'],
  ['function homeReviewHtml', '首页数据速览'],
  ['function checkRate', '统一打卡率口径（首页 7 天 / 月报 30 天）'],
  ['predictGoalDays', '目标达成日预测'],
  ['togglePlanCollapseAll', '计划全部收起'],
  ['planFocusTerm', '计划关联术语'],
  ['reminderBannerHtml', '每日提醒横幅'],
  ['bmrForW', 'BMR 联合趋势'],
  ['aiMarkMastered', '掌握状态 LWW'],
  ['isMastered', '掌握判定'],
  ['aiMasteredTs', '掌握时间戳'],
  ['aiMasteredDel', '掌握移除时间戳'],
  ['AI_REVIEW_TARGET', '复习刷卡目标遍数'],
  ['aiStudyCount', '刷卡遍数读取'],
  ['aiStudyTerm', '点已学习记一遍'],
  ['aiStudyUndo', '误点撤销一遍'],
  ['function aiEnsureRoundBaseline', '轮次基线幂等'],
  ['aiReviewCycle', '复习周期迁移标记'],
  ['aiPass1', '首轮成绩存档'],
  ['aiExtEntries', '外部术语枚举'],
  ['allAiTerms', '内置+外部术语统一视图'],
  ['aiTermIdxList', '术语 idx 列表'],
  ['aiTermByIdx', '按 key 取术语'],
  ['aiSlugOf', '外部术语 slug 生成'],
  ['aiAddTerm', '添加外部术语'],
  ['aiToggleAddTerm', '添加表单开关'],
  ['aiAddTermFromForm', '添加表单提交'],
  ['jsKey', '渲染 key 引号'],
  ['ai-terms-feed.json', '自动化术语 feed 文件'],
  ['readingComplete', '阅读完成(发币/成就)'],
  ['readingCheckAch', '成就解锁检查'],
  ['readingCelebrate', '庆祝 overlay'],
  ['readingRandomCard', '随机金句卡池'],
  ['readingStreakWarningHtml', '断卡预警'],
  ['closeCelebrate', '关闭庆祝'],
  ['READ_ACH', '阅读成就表'],
  ['readGoal', '阅读目标设置'],
  ['readingFinished', '已读书架字段'],
  ['openBookProgress', '更新书籍进度'],
  ['saveBookProgress', '保存书籍进度'],
  ['readingFinishCelebrate', '完读庆祝'],
  ['readingFinishedHtml', '已读书架渲染'],
  ['readingNotesTimelineHtml', '读书卡片时间线'],
  ['readingNoteReview', '随机回顾3张'],
  ['readingWeekStats', '阅读周统计'],
  ['readingWeekGoal', '阅读下周小目标'],
  ['mergeReadingFinished', '已读书架合并'],
  ['pushFinished', '加入已读书架'],
  ['f1', '完读成就-开卷有成'],
  ['f5', '完读成就-博览群书'],
  ['已读书架', '已读书架文案'],
  ['随机回顾 3 张', '读书卡片回顾入口'],
  ['function renderInterview', '求职面试渲染函数'],
  ['function openInterviewEditor', '面试编辑器'],
  ['function saveInterview', '面试保存'],
  ['ivMarkDone', '面试标记完成'],
  ['ivDelete', '面试删除'],
  ['interviewHomeCardHtml', '首页面试卡片'],
  ['state.interviews', '面试数据字段'],
  ['function ivState', '面试状态统一判定（过期口径修复 v2026-12-16a）'],
  ['已过期 · 待确认', '过期面试徽章文案'],
  ['function renderSick', '生病记录渲染函数'],
  ['function openSickEditor', '生病记录编辑器'],
  ['function saveSick', '生病记录保存'],
  ['function deleteSick', '生病记录删除'],
  ['function sickStats', '生病记录统计'],
  ['sickRecords', '生病记录数据字段'],
  ['🤒 生病记录', '生病记录侧边栏入口'],
  ["showCSVModal('sick-' + td + '.csv'", '生病记录 CSV 导出分支'],
  ['histOpen', 'IndexedDB 历史快照打开'],
  ['histTakeSnapshotIfToday', '每日自动快照'],
  ['histListSnapshots', '快照列表'],
  ['histCleanupOld', '快照自动清理'],
  ['renderSnapshotList', '快照面板渲染'],
  ['exportModuleCSV', '按模块导出 CSV'],
  ['downloadCSV', 'CSV 下载'],
  ['showCSVModal', 'CSV 模态框（手机兼容）'],
  ['copyCSV', 'CSV 复制按钮'],
  ['历史快照', '历史快照面板文案'],
  ['按模块导出', 'CSV 导出面板文案'],
];
if(htmlJs){
  for(const [token, desc] of required){
    if(htmlJs.includes(token)) ok('存在：' + token + '（' + desc + '）');
    else bad('缺失：' + token + '（' + desc + '）');
  }
}

// 3) sw.js 缓存版本应随部署递增（仅提示，不强制）
const swRaw = fs.readFileSync(swPath, 'utf8');
const cacheMatch = swRaw.match(/const CACHE\s*=\s*'([^']+)'/);
if(cacheMatch) ok('sw.js 缓存名 = ' + cacheMatch[1]); else bad('sw.js 缓存名未识别');

// 4) 每月统计页 + 月末提醒（2026-08-18 新增）
if(htmlJs){
  const monthlyTokens = [
    ['function renderMonthly', '每月统计页渲染函数'],
    ['function ensurePageBaseline', '页数快照函数'],
    ['function isLastDayOfMonth', '月末判断函数'],
    ['function monthReminderBanner', '月末提醒横幅'],
    ['__monthly', '导航新增每月统计入口'],
    ['每月统计', '每月统计导航文案'],
    ['听/说/读/写', '雅思按四技能统计'],
    ['readPages', '页数快照字段'],
    ['function openBatchTrain', '批量补训练弹窗'],
    ['function doBatchTrain', '批量补训练执行'],
    ['批量补训练达成', '训练卡批量补按钮'],
    ['只能补到昨天', '训练批量补卡拒绝今天/未来（文案）'],
    ["if(ev>=today()){ toast('批量补训练只到昨天", '训练批量补卡拒绝今天/未来（逻辑）'],
    ['function toggleTrainSkip', '今日不训练标记'],
    ['trainSkip', '训练跳过字段(JS 内)'],
    ['function bookPagesMap', '每书页数快照'],
    ['bookStart', '每书月初页数快照'],
    ['bookEnd', '每书月末页数快照'],
    ['各书目', '每月统计按书展示页数'],
    ['function allFoods', '合并食物库(内置+自定义)'],
    ['function saveCustomFood', '自定义食物入库'],
    ['function addCustomFood', '自定义食物+热量添加'],
    ['customFoods', '自定义食物库字段'],
    ['自定义食物名', '三餐自定义食物输入行'],
    ['mini line sm', '套用按钮缩小样式'],
    ["replace(/'/g", 'jsKey 字符串key单引号转义'],
    ['f.qty&&f.qty!==1', '餐次行显示份量'],
    ['fe.qty=mt.qty', '三餐记录存份量'],
    ['function snapshotInputs', '输入保护-快照'],
    ['function restoreInputs', '输入保护-恢复'],
    ["raw[0]==='0'", '防吞小数点(05→0.5)'],
    ['function weekGridHtml', '打卡周视图渲染'],
    ['function bodyFatSeries', '体脂序列取数'],
    ['训练打卡周视图', '训练周视图卡片'],
    ['雅思打卡周视图', '雅思周视图卡片'],
    ['📈 趋势分析', '趋势分析卡'],
    ['function renderNotes', '笔记问答视图渲染'],
    ['function qaAnswer', '问答自测反馈'],
    ['function qaBulk', '问答批量导入'],
    ['function qaWeekList', '每周5条自测抽题(v2026-10-13 由每日改为每周)'],
    ['笔记问答', '导航入口'],
    ['qaReveal', '显示答案按钮'],
    ['从云端同步', '空状态一键同步'],
    ['const BUILTIN_NOTES', '内置笔记数据(v43重做)'],
    ['function seedNotes', '内置数据自动载入'],
    ['function mdRender', '笔记Markdown渲染器(v50)'],
    ['md-body', '笔记阅读排版样式(v50)'],
    ['function toggleSidebar', '侧边栏收起/展开(v52)'],
    ['sb-collapsed', '侧边栏收起样式(v52)'],
    ['📊 学习统计', '笔记问答顶部统计激励卡(v54)'],
    ['连续自测', '统计-连续天数(v54)'],
    ['function allExercises', '合并运动库(自定义+内置)'],
    ['function saveCustomExercise', '自定义运动入库'],
    ['function addCustomExercise', '自定义运动+消耗热量添加'],
    ['customExercises', '自定义运动库字段'],
    ['自定义运动名', '运动自定义输入行'],
    ['ceKcal', '自定义运动消耗输入框'],
    ["e.min?(' · '+e.min+'分钟'):''", '自定义运动行省略时长'],
  ];
  for(const [token, desc] of monthlyTokens){
    if(htmlJs.includes(token)) ok('存在：' + token + '（' + desc + '）');
    else bad('缺失：' + token + '（' + desc + '）');
  }
  const removedTokens = ['SUPABASE_SQL','supaBox','setSupaUrl','setSyncMethod','biliYs','state.bili','habitHeatmapHtml','热力图','hm-wrap','overallStreak','bestStreak','bili-btn','planVideoUrl','qaImport','qaToggleImport','qaImportFile','qaImportBox','🗂 全部问答']; 
  for(const token of removedTokens){
    if(htmlJs.includes(token)) bad('应已移除但仍存在：' + token + '（代码瘦身）');
    else ok('已移除：' + token);
  }
  const verMatch = htmlJs.match(/const APP_VERSION\s*=\s*'([^']+)'/);
  if(verMatch && /^20\d{2}-\d{2}-\d{2}[a-z]?$/.test(verMatch[1])) ok('APP_VERSION 合法: '+verMatch[1]);
  else bad('APP_VERSION 缺失或格式异常（当前 ' + (verMatch?verMatch[1]:'?') + '）');
  // v2026-12-03b：晚餐两档合并——训练 ≈1770/101g、休息 ≈1530/90g；晚餐两天都是 490 饭减半肉正常；差别只有加餐
  if(htmlJs.includes('≈ 1770 kcal · 蛋白 ≈101g') && htmlJs.includes('≈ 1530 kcal · 蛋白 ≈90g')) ok('饮食指南合计已更新（1770/≈101g、1530/≈90g）');
  else bad('饮食指南合计未更新');
  const oldGuide=['≈ 1760–1800 kcal · 蛋白 ≈101g','≈ 1520–1560 kcal · 蛋白 ≈90g','半碗饭、肉少 30g（饭放练后），汤不喝','多肉、不上主食，汤不喝','训练日说「饭减半，肉正常」；休息日说「饭不用，肉和菜给我加一份」','晚 1+','≈ 1800 kcal · 蛋白 88–94g','≈ 1660 kcal · 蛋白 74–80g','正常吃，主食 2/3、汤不喝、肉全份','正常吃，饭面 1/2、汤不喝、肉全份','瑞幸咖啡 1 杯（200 大卡内），不加鸡蛋','≤200 咖啡 + 2蛋','晚餐 16:30','≈ 1290-1390 kcal','轮换菜单（防腻不破热量）','≈ 1830 kcal · 蛋白 92g','≈ 1620 kcal · 蛋白 72g','黑咖 + 2 鸡蛋 + 无糖酸奶','取消下午加餐','饭少一点'];
  const oldLeft=oldGuide.filter(x=>htmlJs.includes(x));
  if(!oldLeft.length) ok('饮食指南旧文案已清零（480–520、两档晚餐差异、晚 1+、旧合计）');
  else bad('饮食指南旧文案残留：'+oldLeft.join(' / '));
  if(!htmlJs.includes('applyGuideMeal') && !htmlJs.includes('applyGuideAll')) ok('饮食指南已删除套用函数与按钮');
  else bad('饮食指南仍残留套用函数');
  if(htmlJs.includes('瑞幸咖啡 1 杯（200 大卡内）+ 2 个鸡蛋') && htmlJs.includes('黑咖 + 1 个水煮蛋')) ok('加餐文案已改训练日瑞幸+2蛋 / 休息日黑咖+1蛋');
  else bad('加餐文案未改两档');
  if(htmlJs.includes('饭半份、肉全份，汤不喝')) ok('午餐饭半份肉全份口径已落盘');
  else bad('午餐口径缺失');
  const dinnerRow="time:'19:00', title:'晚餐', kcal:'≈490', text:'饭减半、肉正常（照点单对照），汤不喝'";
  if(htmlJs.split(dinnerRow).length-1===2) ok('两档晚餐同文案同热量（19:00 · 490 · 饭减半肉正常）');
  else bad('两档晚餐未合并为同文案');
  if(htmlJs.includes('两档只有加餐不同') && htmlJs.includes('一个掌心大小、约 1cm 厚')) ok('两档差异说明与掌心量法已落盘');
  else bad('两档差异说明或掌心量法缺失');
  if(htmlJs.includes('训练日 1750–1800 / 休息日 1500–1600（下限 1400）')) ok('两档热量区间已写入红线');
  else bad('两档热量区间缺失');
  if(htmlJs.includes('摄入别低于 1300')) ok('热量红线已落盘');
  else bad('热量红线缺失');
  if(!htmlJs.includes('function dietGuideHtml') && !htmlJs.includes('🍽️ 今日饮食指南')) ok('今日饮食指南卡已删除');
  else bad('今日饮食指南卡仍存在');
  if(htmlJs.includes("(!dietPlanToday().free && meal==='breakfast')")) ok('饮食模块套用按钮仅早餐');
  else bad('饮食模块套用按钮条件未改');
  // v2026-12-02e：早餐套用只写 2煮蛋 + 牛奶咖啡，主食（馒头 / 全麦面包）由用户自行登记
  const bfMatch=[htmlJs.match(/function dietTrain\(\)[\s\S]*?breakfast:\[([^\]]*)\]/), htmlJs.match(/function dietRest\(\)[\s\S]*?breakfast:\[([^\]]*)\]/)];
  if(bfMatch.length===2 && bfMatch.every(m=>m && m[1].includes("n:'2煮蛋',k:140") && m[1].includes("n:'牛奶咖啡',k:120") && !m[1].includes('面包'))) ok('早餐套用仅含 2煮蛋+牛奶咖啡（训练日 / 休息日）');
  else bad('早餐套用仍含主食项或缺少固定两项');
  if(htmlJs.includes('套用早餐：2煮蛋 + 牛奶咖啡（主食请自行登记）')) ok('早餐套用按钮 title 已提示主食自行登记');
  else bad('早餐套用按钮 title 未更新');
  if(/TRAIN_PLAN[\s\S]*?坐姿弯举/.test(htmlJs)) ok('训练计划已按文档更新（含坐姿弯举等动作）');
  else bad('训练计划未包含文档动作（坐姿弯举缺失）');
  // v2026-10-10b / v2026-10-29a：内置笔记改版（正文覆盖 + 问答去重追加，旧问答保留）
  try{
    const dn = JSON.parse(dataNotesJs.slice(dataNotesJs.indexOf('['), dataNotesJs.lastIndexOf(']') + 1));
    const targets = {
      '【AI学习笔记】M0 认知地基': ['2026-10-10', 14, 'rerank'],
      '【AI学习笔记】M5 需求落地': ['2026-10-10', 25, '图片提示词六件套'],
      '【AI学习笔记】M6 行业商机': ['2026-10-10', 21, 'SLA'],
      '【AI学习笔记】20260902-AI笔记一页纸速记总表': ['2026-10-29', 43, '选型五步']
    };
    for(const [t, [v, cnt, kw]] of Object.entries(targets)){
      const n = dn.find(x => x.title === t);
      if(!n){ bad('内置笔记缺失：' + t); continue; }
      if(n.v === v && n.qa.length === cnt && n.content.includes(kw)) ok('内置笔记已升级：' + t + '（v' + n.v + ' · ' + n.qa.length + ' 问答）');
      else bad('内置笔记版本/问答数不符：' + t + '（v=' + n.v + ' qa=' + n.qa.length + '）');
    }
  }catch(e){ bad('data-notes.js 解析失败：' + e.message); }
  for(const [token, desc] of [['local.bv=nv', '内置笔记正文升级(v2026-10-10b)'], ['qi_notes_qa_bak_', '升级前问答备份(v2026-10-10b)']]){
    if(htmlJs.includes(token)) ok('存在：' + token + '（' + desc + '）');
    else bad('缺失：' + token + '（' + desc + '）');
  }
  // v2026-10-08a 同步修复：加密载体二进制化（ENC2）+ 紧凑 JSON + Gist 1MB 截断自愈覆盖 + 云端诊断行
  const syncTokens = [
    ["return 'ENC2:'+b64FromBytes(all)", '加密载体改为二进制 base64(ENC2)'],
    ["payload.startsWith('ENC2:')", 'decryptText 走 ENC2 分支'],
    ["const o=JSON.parse(atob(payload.slice(4)))", 'decryptText 兼容旧 ENC1 格式'],
    ['const json=JSON.stringify(clone);', '上传改为紧凑 JSON（不带缩进）'],
    ['function gistRawWithRetry', 'raw 直链重试'],
    ['_cloudBroken=true', '标记云端结构性损坏'],
    ['if(_cloudBroken && localHasData()) await forcePush(true)', '截断死锁自动自愈'],
    ['function forcePush', '覆盖云端的强制上传'],
    ['qi_workbench_preoverwrite', '覆盖前留回滚备份'],
    ["getElementById('btnForcePush')", '覆盖云端按钮绑定'],
    ["getElementById('syncDiag')", '诊断行渲染'],
    ["getElementById('btnPull').onclick=()=>pullData(false)", '下载按钮显式非静默（修复 onclick 传 Event 被当 silent）'],
    ["getElementById('btnPush').onclick=()=>pushData(false)", '上传按钮显式非静默'],
  ];
  for(const [token, desc] of syncTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  if(!/'\s*ENC:'\+btoa\(JSON\.stringify/.test(htmlJs)) ok('旧的 5 倍膨胀加密格式已移除');
  else bad('旧的 5 倍膨胀加密格式仍存在');
  if(!/JSON\.stringify\(clone,null,2\)/.test(htmlJs)) ok('上传已不再使用缩进序列化');
  else bad('上传仍使用缩进序列化（体积浪费）');
  // HTML 结构类检查（不在 <script> 内，需读整份 HTML）
  const htmlRaw = fs.readFileSync(htmlPath, 'utf8');
  for(const [token, desc] of [['id="btnForcePush"', '设置页「用本机数据覆盖云端」按钮'], ['id="syncDiag"', '同步区诊断行占位']]){
    if(htmlRaw.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc);
  }
  // v2026-11-11a 阶段一：本地备份脱敏 + 真实下载（D1/D2/D3）
  const stage1Tokens = [
    ['function serializeBackup', '统一备份序列化（脱敏单一来源）'],
    ['function purgeSecrets', '剔除 PAT/口令'],
    ['function downloadBackup', '备份真实下载按钮逻辑'],
    ["id=\"btnDownloadBackup\"", '备份弹窗「下载文件」按钮（HTML 属性）'],
    ['delete clone.settings.gistToken', '备份剔除 GitHub Token'],
    ['delete clone.settings.encPass', '备份剔除加密口令'],
  ];
  for(const [token, desc] of stage1Tokens){
    if(htmlJs.includes(token) || htmlRaw.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  if(!/JSON\.stringify\(state,null,2\)/.test(htmlJs)) ok('本地备份已不再裸序列化整个 state（密钥不再泄露）');
  else bad('本地备份仍裸序列化整个 state（密钥泄露风险）');
  // v2026-11-12：AI 本轮遍数分层轮次（每轮每卡刷满 3 遍）+ 配置持久化 + 每日自测移除
  for(const [token, desc] of [
    ['aiRoundStudy:{}', '本轮遍数字段'],
    ['aiQueueTs:{}', '入队时间戳字段'],
    ['aiRoundBaselineV2:0', '轮次基线标记字段'],
    ['function aiEnsureRoundBaseline', '轮次基线幂等'],
    ['本轮已完成 ', '进度卡标题轮次+词数'],
    ['🏁 累计完成 ', '累计完成轮数文案'],
    ['答错排进优先复习，次日出现在今日卡片', '周测答错新文案'],
    ['function aiRoundCount', '本轮遍数读取'],
    ['function aiRoundLayer', '当前遍数层'],
    ['function aiRoundDone', '本轮完成判定'],
    ['function aiQueuePending', '插队未消解判定'],
    ['function aiAdvanceRound', '轮次推进'],
    ['function aiCheckRound', '轮次计数'],
    ['function aiTodayPicks', '每日抽卡'],
    ['function aiDayDone', '当日打卡判定'],
    ['aiReviewRound:0', '复习轮次默认字段'],
    ['复习今日 AI 术语', '首页待办复习文案'],
    ['id="gistRemembered"', '设置页「已记住」提示'],
    ['_def, _rem, _cur', 'mergeState 本机 settings 优先'],
    ["state.aiQueueTs[k]=Date.now()", 'feed 新词入队'],
    ["'aiRoundStudy','aiQueueTs','aiRoundBaselineV2'", 'mergeState 新字段登记'],
    ['全部词各刷满 3 遍', '轮次完成文案'],
  ]){
    if(htmlJs.includes(token) || htmlRaw.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // 反向锁：已删除的旧模式不得复活（残留键 aiDailyQuiz/aiDailyQuizDone 允许存在，但函数与控件必须清零）
  for(const [token, desc] of [
    ['function aiReviewActive', '持续复习模式判定'],
    ['function aiAllMastered', '全掌握判定'],
    ['function aiToggleKeepReview', '持续复习开关'],
    ['function aiToggleDailyQuiz', '每日自测开关'],
    ['function aiDailyQuizRender', '每日自测渲染'],
    ['function aiDailyQuizQuestions', '每日自测抽题'],
    ['function aiDailyQuizAnswer', '每日自测答题'],
    ['function aiDailyQuizReset', '每日自测重做'],
    ['function markTerm', '卡片掌握按钮'],
    ['aiKeepReview:true', '持续复习默认开配置'],
    ['📝 每日自测', '每日自测 chip'],
    ['🎯 持续复习', '持续复习 chip'],
    ['aiDailyQuizRender()', '每日自测渲染调用'],
    ['aiMasteredEver', '累计达成次数字段'],
    ['function aiReadyCount', '刷满目标遍数统计'],
    ['function aiRoundsTotal', '总刷卡遍数统计'],
    ['累计达成', '累计达成文案'],
    ['总刷卡遍数', '总刷卡遍数进度条'],
    ['刷满 ${AI_REVIEW_TARGET} 遍的词', '刷满3遍的词进度条'],
    ['首轮已学完', '首轮成绩展示'],
    ['下面按层级', '层级分布引导句'],
    ['答错会自动把该术语标记为未掌握', '周测旧答错文案'],
    ['已掌握 ${totalDone}', '标题静态已掌握比例'],
  ]){
    if(!htmlJs.includes(token) && !htmlRaw.includes(token)) ok('已移除：' + desc);
    else bad('残留：' + desc + '（token: ' + token + '）');
  }
  // 首页顶部进度必须取「今日待办清单」的完成情况，不能再按 ACTIVE_MODULES 计数
  const homeBody = htmlJs.match(/function renderHome\(\)\{[\s\S]*?\n\}/);
  if(homeBody && /todayChecklistItems\(\)/.test(homeBody[0]) && !/ACTIVE_MODULES\.filter\(m=>dayDone/.test(homeBody[0])) ok('首页进度取待办清单完成情况');
  else bad('首页进度口径未切换到 todayChecklistItems()');
  if(!/我的栏目/.test(htmlJs)) ok('首页已移除「我的栏目」');
  else bad('首页仍存在「我的栏目」');
  // SW 缓存名必须随部署递增；MIN_SW 为历史最低基线，升到更高版本时请同步调高，
  // 否则无法发现「忘了升缓存」。floor 检查可防止误设旧值/笔误，且部署无需再改本断言。
  const MIN_SW = 141;
  if(cacheMatch){
    const m = cacheMatch[1].match(/^qi-workbench-v(\d+)$/);
    if(m && parseInt(m[1],10) >= MIN_SW) ok('SW 缓存名合法且 ≥ v'+MIN_SW+': '+cacheMatch[1]);
    else bad('SW 缓存名异常或未递增: '+cacheMatch[1]);
  } else bad('SW 缓存名缺失');
  // v2026-10-13a：笔记问答 + 雅思输出改「每周一次 · 必须有产出物」；雅思考试倒计时
  const weekTokens = [
    ['function weeklyTaskItems', '本周任务数据'],
    ['function weeklyTasksHtml', '本周任务卡片'],
    ['function ieltsWeekOutput', '本周雅思产出物统计'],
    ['function ieltsExamCountdownHtml', '雅思考试倒计时横幅'],
    ['function openIeltsMakeup', '雅思补打卡弹层'],
    ['function doIeltsMakeup', '雅思单日补卡'],
    ['function doBatchIeltsMakeup', '雅思批量补卡'],
    ['function ieltsPartsSyncOn', '雅思补卡 parts 映射'],
    ['function migrateIeltsDoneFlags', '雅思 done 字段迁移'],
    ['parts.listening && parts.listening.done', 'CSV 听力列 key 修正'],
    ['parts.speaking && parts.speaking.done', 'CSV 口语列 key 修正'],
    ['parts.reading && parts.reading.done', 'CSV 阅读列 key 修正'],
    ['parts.writing && parts.writing.done', 'CSV 写作列 key 修正'],
    ['function weekKeyOf', '周起始日计算'],
    ['function ymdToDate', '日期字符串转 Date'],
    ['function qaWeekList', '每周5条自测抽题'],
    ['qaWeekly', '按周锁定的自测字段'],
    ['📌 本周任务', '首页本周任务卡片标题'],
    ['WEEK_OUTPUT_HINT', '产出物说明常量'],
    ['out:1', '雅思菜单输出型标记'],
    ['x.out', '输出型判定（ieltsWeekOutput）'],
    ['距离雅思考试还有', '倒计时文案'],
    ['setIeltsExamDate', '设置页考试日期输入框(JS)'],
    ['ieltsExamDate', '考试日期字段'],
    ['本周问答自测（每周 5 条）', '笔记页改为周维度'],
    ['本周进度', '统计卡改为本周进度'],
    ['📤 本周输出', '雅思页本周输出区块'],
  ];
  for(const [token, desc] of weekTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  for(const token of ['function qaDayList']){
    if(htmlJs.includes(token)) bad('每日问答抽题应已改为每周但仍存在：' + token);
    else ok('已移除：' + token);
  }
  // 笔记问答必须从「每日待办」挪到「本周任务」，不能两处都出现
  const tciBody = htmlJs.match(/function todayChecklistItems\(\)\{[\s\S]*?\n\}/);
  if(tciBody && !/__notes/.test(tciBody[0])) ok('今日待办已不含笔记问答（移到本周任务）');
  else bad('今日待办仍含笔记问答条目');
  const wtiBody = htmlJs.match(/function weeklyTaskItems\(\)\{[\s\S]*?\n\}/);
  if(wtiBody && /__notes/.test(wtiBody[0]) && /ieltsWeekOutput\(\)/.test(wtiBody[0])) ok('本周任务含「笔记自测 + 雅思输出」两项');
  else bad('本周任务项不完整');
  const htmlRaw2 = fs.readFileSync(htmlPath, 'utf8');
  if(htmlRaw2.includes('id="setIeltsExamDate"')) ok('存在：设置页考试日期 input');
  else bad('缺失：设置页考试日期 input');
  // v2026-10-13b：新闻 / 阅读「一句话产出」（不强制，留白也记录；连续留白 ≥3 天首页提醒）
  const takeTokens = [
    ['const TAKEAWAY_ANGLES', 'PM 视角起手式常量'],
    ['const TAKEAWAY_KINDS', '新闻/阅读产出配置'],
    ['function takeawayHtml', '一句话产出输入卡'],
    ['function takeawayBlank', '「没想法」留白按钮'],
    ['function takeawayFill', '角度 chip 一键填入'],
    ['function takeawayClear', '清除已填产出'],
    ['function takeawayWeekStats', '近 7 天产出 / 留白统计'],
    ['function takeawayBlankStreak', '连续留白天数'],
    ['function takeawayBlankAlertHtml', '连续留白首页提醒'],
    ['💡 一句话产出', '产出卡标题'],
    ['takeawayHtml(\'news\')', '新闻页挂产出卡'],
    ['takeawayHtml(\'reading\')', '阅读页挂产出卡'],
    ['takeTs', '产出写入时间戳'],
  ];
  for(const [token, desc] of takeTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // 连续留白提醒必须挂在首页，且阈值 3 天
  const tbaBody = htmlJs.match(/function takeawayBlankAlertHtml\(\)\{[\s\S]*?\n\}/);
  if(tbaBody && /n<3/.test(tbaBody[0])) ok('连续留白提醒阈值为 3 天');
  else bad('连续留白提醒阈值不是 3 天');
  const homeBody2 = htmlJs.match(/function renderHome\(\)\{[\s\S]*?\n\}/);
  if(homeBody2 && /takeawayBlankAlertHtml\(\)/.test(homeBody2[0])) ok('首页已挂连续留白提醒');
  else bad('首页未挂连续留白提醒');
  if(!/takeawayHtml\('notes'\)/.test(htmlJs)) ok('产出卡只挂新闻/阅读两个输入源');
  else bad('产出卡挂到了非输入源');
  // v2026-10-14a：体重/能量「让漂移可见」（7日均体重 · 热量漂移预警 · 盈余直给 · 停滞先查摄入）
  const energyTokens = [
    ['const KCAL_PER_KG = 7700', '脂肪热量换算常量'],
    ['function kcalIntakeOf', '某日摄入热量'],
    ['function kcalExOf', '某日运动消耗'],
    ['function tdeeOf', 'TDEE 估算（BMR×系数+运动）'],
    ['function dayEnergy', '当日能量收支'],
    ['function energyAvg', '近 N 日均值'],
    ['function weightMA', '体重 N 日均值'],
    ['function kcalDrift', '热量漂移计算'],
    ['function kcalDriftHtml', '热量漂移预警横幅'],
    ['function weightEnergyCardHtml', '体重趋势与能量收支卡'],
    ['⚖️ 体重趋势与能量收支', '综合卡标题'],
    ['7 日均体重(kg)', '7 日均体重口径'],
    ['先查摄入，不要先加训练', '停滞时指向饮食而非训练'],
    ['weightEnergyCardHtml()', '体重页挂综合卡'],
  ];
  for(const [token, desc] of energyTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // v2026-10-14b：活动系数可校准（默认 1.40）+ 近 8 周摄入折线
  const actTokens = [
    ['const ACT_FACTOR_DEFAULT = 1.40', '活动系数默认值 1.40（骑车通勤+6000步）'],
    ['function actFactor(', '活动系数读取（设置优先，越界回落默认）'],
    ['function actFactorLabel(', '活动系数档位文案'],
    ['function kcalExAvg(', '近 N 日日均已记录运动消耗'],
    ['function maintenanceKcal(', '维持体重所需日均摄入'],
    ['function kcalWeeks(', '近 N 周周均摄入'],
    ['function kcalWeeksChart(', '8 周摄入折线图'],
    ['function kcalWeeksHtml(', '8 周摄入卡'],
    ['📈 近 8 周摄入', '8 周卡标题'],
    ['维持线 ${maint}', '维持线参考标注'],
    ["afSel.value=actFactor().toFixed(2)", '打开设置回填活动系数（补两位小数）'],
    ["if(afSel.selectedIndex<0) afSel.value='1.40'", '回填兜底：绝不留下空白下拉'],
    ['if(afRaw && af>=1.1 && af<=2.0) s.actFactor=af;', '设置保存写入活动系数（异常值保持不动）'],
    ['actFactor:1.40', '默认设置含 actFactor'],
  ];
  for(const [token, desc] of actTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // HTML 属性（id="xxx"）不在 <script> 抽取内容里，必须查整份 HTML
  const htmlRaw3 = fs.readFileSync(htmlPath, 'utf8');
  if(htmlRaw3.includes('id="setActFactor"')) ok('存在：设置页活动系数下拉（HTML 属性）');
  else bad('缺失：设置页活动系数下拉 id="setActFactor"');
  if(/value="1\.40">1\.40 中低/.test(htmlRaw3)) ok('活动系数下拉含 1.40 推荐档');
  else bad('活动系数下拉缺少 1.40 推荐档');
  // v2026-10-14c：运动消耗可导出（原「训练打卡」表只有布尔值 + 过滤条件会丢掉未打卡但有运动的天）
  const exportTokens = [
    ["rows.push(['日期', '有运动/训练打卡', '标记不训练', '运动明细', '运动消耗(kcal)'])", '训练打卡表补上运动明细与消耗，列名统一为有运动/训练打卡'],
    ['if(!r.trainDone && !r.trainSkip && !exs.length) return;', '过滤条件放宽：有运动明细也算有效行'],
    ["} else if(mod === 'mana-exercise'){", '新增运动消耗明细导出分支'],
    ["rows.push(['日期', '运动项目', '时长(分钟)', 'MET', '消耗(kcal)', '组数', '次数', '重量(kg)', '当日合计(kcal)', '有运动/训练打卡', '标记不训练'])", '明细表表头（含力量明细三列）'],
    ["showCSVModal('exercise-' + td + '.csv'", '明细表文件名 exercise-*.csv'],
  ];
  for(const [token, desc] of exportTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // 回归锁：旧的三列表头 + 会把未打卡日整行丢弃的过滤条件，都不许回来
  if(!/rows\.push\(\['日期', '训练完成', '标记不训练'\]\);/.test(htmlJs)) ok('旧的三列训练表头已移除');
  else bad('旧的三列训练表头仍存在');
  if(!/if\(!r\.trainDone && !r\.trainSkip\) return;/.test(htmlJs)) ok('会丢弃未打卡日的旧过滤条件已移除');
  else bad('会丢弃未打卡日的旧过滤条件仍存在');
  // v2026-10-15a：产出池（写过的不再丢）+ 标签自由化（出口不预设为面试）
  const outTokens = [
    ['const OUTPUT_TAGS_BASE', '用途标签基础集（面试素材只是其一）'],
    ['function allOutTags(', '标签全集（预设 + 自定义去重）'],
    ['function addOutTagPrompt(', '自定义标签'],
    ['function migrateOutputs(', '历史产出迁移'],
    ['s.outputs = Array.isArray(s.outputs)', 'load 初始化 outputs'],
    ['migrateOutputs(s);', 'load 调用迁移'],
    ['function opId(', '产出 id 生成'],
    ['function outputsAll(', '产出池列表（时间倒序）'],
    ['function outputUpsert(', '产出写入/更新'],
    ['function outputRemove(', '产出删除'],
    ['function outputStats(', '产出统计'],
    ['function delOutput(', '单条删除'],
    ['function renderOutputs(', '我的产出页面'],
    ['function takeawayPick(', '顺手选标签'],
    ['__outputs\') renderOutputs()', 'render 分支'],
    ["view:'__outputs'", '侧栏入口'],
    ['remote.outputs||[]', '云同步合并产出池'],
    ['💡 我的产出', '产出页标题'],
    ['不会再被明天覆盖', '不再覆盖的提示文案'],
  ];
  for(const [token, desc] of outTokens){
    if(htmlJs.includes(token)) ok('存在：' + desc);
    else bad('缺失：' + desc + '（token: ' + token + '）');
  }
  // 关键回归锁：写想法必须同步进池，清除必须同步出池，否则两边不一致
  const setBody = htmlJs.match(/function setTakeaway\(kind,val\)\{[\s\S]*?\n\}/);
  if(setBody && /outputUpsert\(/.test(setBody[0])) ok('setTakeaway 已同步写入产出池');
  else bad('setTakeaway 未写入产出池');
  if(/function takeawayClear\(kind\)\{[^}]*outputRemove\(/.test(htmlJs)) ok('takeawayClear 已同步移出产出池');
  else bad('takeawayClear 未同步移出产出池');
  if(/function takeawayBlank\(kind\)\{[^}]*outputRemove\(/.test(htmlJs)) ok('takeawayBlank 已同步移出产出池');
  else bad('takeawayBlank 未同步移出产出池');
  // 标签 chip 必须渲染自定义标签，不能只剩原来 4 个 PM 角度
  if(/allOutTags\(\)\.map\(t=>/.test(htmlJs)) ok('标签 chip 渲染自定义标签全集');
  else bad('标签 chip 仍写死为固定角度');

  if(htmlRaw3.includes('<option value="mana-exercise">')) ok('设置页含运动消耗明细导出选项（HTML 属性）');
  else bad('设置页缺少 mana-exercise 导出选项');
  // v2026-10-14d 回归锁：活动系数下拉曾因 String(1.4)==="1.4" 匹配不上 option 的 "1.40"
  // 而被置成空白，且下次保存会被静默冲回 1.40。这两种写法都不许回来。
  if(!/setActFactor'\)\.value=String\(actFactor\(\)\)/.test(htmlJs)) ok('已移除会丢尾零的 String(actFactor()) 回填');
  else bad('会丢尾零的 String(actFactor()) 回填仍存在');
  if(!/s\.actFactor=\(af>=1\.1&&af<=2\.0\)\? af : 1\.40/.test(htmlJs)) ok('已移除会静默重置为默认的保存写法');
  else bad('会静默重置为默认的保存写法仍存在');
  // select 的 option value 必须都是两位小数，才能和 toFixed(2) 对上
  const optVals = [...htmlRaw3.matchAll(/<option value="(1\.\d+)">/g)].map(m=>m[1]);
  if(optVals.length===5 && optVals.every(v=>/^1\.\d{2}$/.test(v))) ok('活动系数 5 个 option value 均为两位小数');
  else bad('活动系数 option value 不是两位小数：' + JSON.stringify(optVals));
  // tdeeOf 必须读可配置系数，不能再乘硬编码 ACT_FACTOR
  const tdeeBody = htmlJs.match(/function tdeeOf\(d\)\{[\s\S]*?\n\}/);
  if(tdeeBody && /\* actFactor\(\)/.test(tdeeBody[0])) ok('tdeeOf 使用可配置活动系数');
  else bad('tdeeOf 未使用可配置活动系数');
  if(!/\* ACT_FACTOR\)/.test(htmlJs)) ok('硬编码 ACT_FACTOR 乘法已移除');
  else bad('仍存在硬编码 ACT_FACTOR 乘法');
  const manaBody2 = htmlJs.match(/function renderMana\(\)\{[\s\S]*?\n\}/);
  if(manaBody2 && /kcalWeeksHtml\(\)/.test(manaBody2[0])) ok('体重页已挂 8 周摄入折线');
  else bad('体重页未挂 8 周摄入折线');
  // TDEE 口径必须改：旧代码 out = BMR + 运动（低估约 25%）
  if(/const out=tdeeOf\(today\(\)\)/.test(htmlJs)) ok('饮食区热量支出已改用 TDEE 口径');
  else bad('饮食区热量支出仍是旧的 BMR+运动 口径');
  if(!/const out=Math\.round\(bmr\(\)\)\+exTotal/.test(htmlJs)) ok('旧的 BMR+运动 口径已移除');
  else bad('旧的 BMR+运动 口径仍存在');
  // 漂移预警阈值 10%
  const driftBody = htmlJs.match(/function kcalDriftHtml\(\)\{[\s\S]*?\n\}/);
  if(driftBody && /Math\.abs\(d\.pct\)<10/.test(driftBody[0])) ok('热量漂移预警阈值为 ±10%');
  else bad('热量漂移预警阈值不是 ±10%');
  const homeBody3 = htmlJs.match(/function renderHome\(\)\{[\s\S]*?\n\}/);
  if(homeBody3 && /kcalDriftHtml\(\)/.test(homeBody3[0]) && /homeReviewHtml\(\)/.test(homeBody3[0]) && !/weightEnergyCardHtml\(\)/.test(homeBody3[0])) ok('首页已挂漂移预警 + 数据速览（体重综合卡只在体重页）');
  else bad('首页未挂漂移预警 / 数据速览，或仍挂体重综合卡');
  const examRead = htmlJs.match(/s\.ieltsExamDate=\(document\.getElementById\('setIeltsExamDate'\)\.value\|\|''\)\.trim\(\);/);
  if(examRead) ok('设置保存时读取考试日期'); else bad('设置保存未读取考试日期');
}

// v2026-11-11b 行为级回归：真正执行 aiLearn()，捕获「语法校验 + 字符串断言抓不到」的运行时错误。
// 事故背景：aiLayerProgressHtml() 漏声明 all → ReferenceError → AI 模块点击后整块不渲染（白屏）。
// 维护提示：以下为最小化浏览器 API 桩；若日后顶层初始化新增 API 调用，需在此补桩。
(function runtimeChecks(){
  const vm = require('vm');
  const raw = fs.readFileSync(htmlPath, 'utf8');
  const blocks = raw.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const appJs = blocks.length ? blocks[blocks.length-1].replace(/^<script>/,'').replace(/<\/script>$/,'') : '';
  if(!appJs){ bad('AI 视图运行时校验：未抽取到主脚本'); return; }
  const p0 = appJs.indexOf('function aiLayerProgressHtml()');
  const p1 = appJs.indexOf('function aiLearn()');
  const progBody = p0>=0 && p1>p0 ? appJs.slice(p0, p1) : '';
  if(/const all\s*=\s*aiTermIdxList\(\)/.test(progBody)) ok('aiLayerProgressHtml 已声明 all（防 ReferenceError 白屏回归）');
  else bad('aiLayerProgressHtml 缺少 all 声明（AI 视图会白屏）');
  const gen = t => new Proxy(t, {get:(o,k)=>k in o?o[k]:()=>undefined, set:(o,k,v)=>{o[k]=v;return true}});
  const mkEl = () => gen({
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    style:new Proxy({},{get:()=>'',set:()=>true}), dataset:{}, children:[], childNodes:[], options:[],
    value:'', innerHTML:'', textContent:'', checked:false,
    querySelectorAll:()=>[], querySelector:()=>mkEl(), getBoundingClientRect:()=>({top:0,left:0,width:0,height:0}),
    appendChild(){}, removeChild(){}, remove(){}, focus(){}, blur(){}, click(){}, setAttribute(){},
    getAttribute:()=>null, addEventListener(){}, removeEventListener(){}, insertAdjacentHTML(){},
    closest:()=>null, contains:()=>false, scrollIntoView(){}, cloneNode:()=>mkEl()
  });
  const store = {};
  const Notif = Object.assign(function(){}, {permission:'default', requestPermission:()=>Promise.resolve('default')});
  const win = {
    document: gen({getElementById:()=>mkEl(), querySelector:()=>mkEl(), querySelectorAll:()=>[],
      createElement:()=>mkEl(), body:mkEl(), documentElement:mkEl(), head:mkEl(),
      addEventListener(){}, removeEventListener(){}, createTextNode:()=>mkEl(), cookie:'', title:''}),
    localStorage:{getItem:k=>(k in store?store[k]:null), setItem:(k,v)=>{store[k]=String(v)},
      removeItem:k=>{delete store[k]}, clear:()=>{}, key:()=>null, length:0},
    console:{log(){},warn(){},error(){}}, addEventListener(){}, removeEventListener(){}, scrollY:0, scrollTo(){},
    matchMedia:()=>({matches:false,addListener(){},addEventListener(){}}),
    location: gen({href:'https://x/', protocol:'https:', search:'', reload(){}}),
    open:()=>null, requestAnimationFrame:()=>0, confirm:()=>true, prompt:()=>'', alert:()=>{},
    atob:s=>Buffer.from(s,'base64').toString('binary'), btoa:s=>Buffer.from(s,'binary').toString('base64'),
    Notification:Notif, setTimeout:()=>0, setInterval:()=>0, clearInterval:()=>{}, clearTimeout:()=>{},
    fetch:()=>Promise.reject(new Error('offline')),
    navigator: gen({serviceWorker:gen({register:()=>Promise.resolve({}), addEventListener(){}}), onLine:true,
      clipboard:{writeText:()=>Promise.resolve()}}),
    crypto: require('crypto').webcrypto, Blob:function(){}, FileReader:function(){},
    TextEncoder, TextDecoder, URL
  };
  win.window=win; win.self=win; win.globalThis=win;
  const ctx = vm.createContext(win);
  const tail = '\n;try{ globalThis.__R=aiLearn(); globalThis.__E=null; }catch(e){ globalThis.__E=e.name+": "+e.message; }'
             + '\n;try{ state.aiQueueTs={}; state.aiQueueTs[0]=Date.now(); globalThis.__R2=aiLearn(); globalThis.__E2=null; }catch(e){ globalThis.__E2=e.name+": "+e.message; }';
  // v2026-11-11c P0 行为级断言：在同一个 vm 上下文里真正调用数据链 / CSV / 合并 / 备份 / AI 判定函数，
  // 而不是只验「字符串在不在」。覆盖 Q1/Q7/Q14/Q15/Q16 的核心口径。
  const p0Script = `
;globalThis.__P0ERR=null;
;try{ (function(){
  const R={};
  try{
    state.settings.gistToken='SECRET_PAT_X'; state.settings.encPass='SECRET_PASS_X';
    R.backup=serializeBackup({stripSecrets:true,pretty:false});
  }catch(e){ R.backupErr=e.name+': '+e.message; }
  try{
    state.aiReviewRound=0; state.aiDailyQuizDone={}; state.aiDailyQuiz={}; state.aiDaily={}; state.readDaily={};
    mergeState({ aiReviewRound:3, aiReviewRoundStartTs:100, aiDailyQuizDone:{'2026-11-11':true},
      aiDailyQuiz:{'q1':{sel:{}}}, aiDaily:{'2026-11-11':[1,2]},
      readDaily:{'2026-11-10':{pages:{'A':10},total:{'A':100},ts:1}},
      readPages:{'2026-11':{bookStart:{'A':0},bookEnd:{'A':12}}} });
    R.mergeRound=state.aiReviewRound; R.mergeQuiz=!!state.aiDailyQuizDone['2026-11-11'];
    R.mergeDaily=!!state.aiDaily['2026-11-11']; R.mergeRead=!!state.readDaily['2026-11-10'];
    R.mergePages=(state.readPages['2026-11']||{}).bookEnd;
  }catch(e){ R.mergeErr=e.name+': '+e.message; }
  try{
    state.readPages={'2026-09':{bookStart:{'B':0},bookEnd:{'B':0}}};
    state.readDaily={'2026-09-01':{pages:{'B':0},total:{'B':100},ts:1},'2026-09-30':{pages:{'B':30},total:{'B':100},ts:2}};
    R.pages=computeMonthPages('2026-09').pages;
    state.readDaily['2026-09-15']={pages:{'B':5},total:{'B':100},ts:3};
    R.pagesAfterRegression=computeMonthPages('2026-09').pages;
    state.readPages={'2026-08':{bookStart:{'B':50},bookEnd:{'B':10}}};
    state.readDaily={'2026-08-02':{pages:{'B':10},total:{'B':100},ts:1}};
    R.negative=computeMonthPages('2026-08').pages;
  }catch(e){ R.pagesErr=e.name+': '+e.message; }
  globalThis.__CSV={};
  globalThis.showCSVModal=function(name,text){ globalThis.__CSV[name]=text; };
  try{
    state.modules.ielts={records:{'2026-11-11':{parts:{},menu:{picks:[1,6],done:{1:true}}}}};
    exportModuleCSV('ielts'); R.csvIelts=globalThis.__CSV['ielts-'+today()+'.csv']||'';
  }catch(e){ R.csvIeltsErr=e.name+': '+e.message; }
  try{
    state.aiMastered=[0]; state.aiMasteredTs={0:Date.now()}; state.aiMasteredDel={}; state.aiStudy={0:3};
    exportModuleCSV('ai'); R.csvAi=globalThis.__CSV['ai-terms-'+today()+'.csv']||'';
  }catch(e){ R.csvAiErr=e.name+': '+e.message; }
  try{
    state.readDaily={'2026-11-10':{pages:{'B':10},total:{'B':100},ts:1},'2026-11-11':{pages:{'B':30},total:{'B':100},ts:2}};
    state.modules.reading={records:{'2026-11-11':{done:true}}};
    exportModuleCSV('reading'); R.csvReading=globalThis.__CSV['reading-'+today()+'.csv']||'';
  }catch(e){ R.csvReadingErr=e.name+': '+e.message; }
  try{
    // 放纵额度逐日存档 CSV
    state=defaultState();
    const fr=rec('mana');
    fr['2026-12-20']={freeMeal:true, meals:{dinner:[{n:'火锅',k:1200}]}, nightNote:'聚餐'},
    fr['2026-12-21']={nightNote:'没吃上正经饭'};
    fr['2026-12-19']={weight:60}; // 无关记录不导出
    exportModuleCSV('mana-freeMeal'); R.csvFreeMeal=globalThis.__CSV['freemeal-'+today()+'.csv']||'';
  }catch(e){ R.csvFreeMealErr=e.name+': '+e.message; }
  try{
    state.aiMastered=allAiTerms().map(x=>x.key);
    state.settings.aiKeepReview=true; state.settings.aiDailyQuiz=false;
    state.aiDaily={}; state.aiDaily[today()]=[0,1,2];
    state.aiDailyQuizDone={}; state.aiStudyTs={};
    R.aiDone=aiDayDone();
  }catch(e){ R.aiDoneErr=e.name+': '+e.message; }
  try{ renderReading(); R.renderReading='ok'; }catch(e){ R.renderReadingErr=e.name+': '+e.message; }
  try{ renderMonthly(); R.renderMonthly='ok'; }catch(e){ R.renderMonthlyErr=e.name+': '+e.message; }
  try{ ensurePageBaseline(); R.baseline='ok'; }catch(e){ R.baselineErr=e.name+': '+e.message; }
  // P1：人为让 aiLearn 抛错，验证 renderModule 会渲染兜底卡片而不是整页白屏
  try{
    var __mainEl=document.createElement('div');
    var __origGet=document.getElementById;
    document.getElementById=function(id){ return id==='main' ? __mainEl : __origGet(id); };
    var __origLearn=aiLearn;
    aiLearn=function(){ throw new Error('模拟模块渲染异常'); };
    try{ renderModule('ai'); }catch(e){ R.fallbackThrew=e.name+': '+e.message; }
    R.fallbackHtml=__mainEl.innerHTML;
    aiLearn=__origLearn;
    document.getElementById=__origGet;
  }catch(e){ R.fallbackErr=e.name+': '+e.message; }
  globalThis.__P0=R;
})(); }catch(e){ globalThis.__P0ERR=e.name+': '+e.message; }
`;
  // v2026-11-12 行为级断言：本轮遍数分层轮次、插队/出队、轮次基线、配置持久化
  const v7Script = `
;globalThis.__V7ERR=null;
;try{ (function(){
  const V={};
  const oList=aiTermIdxList, oRerender=aiRerender, oSave=save, oToast=toast, oCheck=aiCheckRound, oRenderModule=renderModule;
  aiRerender=function(){}; save=function(){}; toast=function(){}; renderModule=function(){};
  try{
    const idx=[0,1,2,3,4,5,6,7,8,9,10,11];
    aiTermIdxList=function(){ return idx.slice(); };
    let advance=0; aiCheckRound=function(){ if(aiRoundDone()) advance++; };
    state.aiRoundStudy={}; state.aiQueueTs={}; state.aiStudyTs={}; state.aiStudy={};
    state.aiMastered=[]; state.aiMasteredTs={}; state.aiMasteredDel={};
    state.aiReviewRound=0; state.aiDaily={};
    let day=0, dup=0;
    while(day<20 && !aiRoundDone()){
      day++; state.aiDaily={};
      const p=aiTodayPicks();
      if(new Set(p).size!==p.length) dup++;
      p.forEach(i=>aiStudyTerm(i));
    }
    V.days=day; V.dup=dup; V.full=aiRoundDone();
    V.counts=idx.map(i=>aiRoundCount(i));
    V.advance=advance;
    aiStudyTerm(0); V.extraCount=aiRoundCount(0);
    const masteredBefore=(state.aiMastered||[]).length;
    state.aiReviewRound=0; aiAdvanceRound();
    V.roundAfter=state.aiReviewRound; V.countsAfter=idx.map(i=>aiRoundCount(i));
    V.masteredKept=(state.aiMastered||[]).length===masteredBefore;
  }catch(e){ V.t43Err=e.name+': '+e.message; }
  try{
    state.aiRoundStudy={0:3}; state.aiStudy={0:3}; state.aiStudyTs={0:Date.now()};
    aiStudyUndo(0); V.undoCount=aiRoundCount(0); V.undoStudy=aiStudyCount(0);
  }catch(e){ V.t46Err=e.name+': '+e.message; }
  try{
    state.aiRoundStudy={}; state.aiQueueTs={}; state.aiStudyTs={}; state.aiStudy={}; state.aiDaily={};
    const n=Date.now(); state.aiQueueTs[3]=n; state.aiQueueTs[11]=n;
    const p=aiTodayPicks();
    V.priorBoth=p.indexOf(3)>=0 && p.indexOf(11)>=0;
    V.priorFront=p.slice(0,2).every(i=>i===3||i===11);
    aiStudyTerm(11); V.out=!aiQueuePending(11);
  }catch(e){ V.t47Err=e.name+': '+e.message; }
  try{
    const n=Date.now();
    state.aiQueueTs={0:n}; state.aiStudyTs={0:n-100000}; state.aiRoundStudy={0:1};
    mergeState({aiStudyTs:{0:n-200000}, aiQueueTs:{}, aiRoundStudy:{0:2}});
    V.antiPending=aiQueuePending(0); V.mRound=aiRoundCount(0);
  }catch(e){ V.t48Err=e.name+': '+e.message; }
  // T28：直接调用周测答错入口，验证不改掌握/不写复习时间/次日必进前 5
  try{
    aiTermIdxList=oList;
    const qs=aiQuizQuestions();
    if(!qs.length) V.t28Err='no questions';
    else{
      const q=qs[0], wrong=(q.correctOpt+1)%q.opts.length;
      state.aiRoundStudy={}; state.aiQueueTs={}; state.aiStudyTs={}; state.aiStudy={}; state.aiDaily={};
      state.aiMastered=[7,8]; state.aiMasteredTs={}; state.aiMasteredDel={};
      const before=(state.aiMastered||[]).slice().sort().join(',');
      aiQuizAnswer(0, wrong);
      V.q28Queue=!!(state.aiQueueTs||{})[q.correct];
      V.q28Mastered=(state.aiMastered||[]).slice().sort().join(',')===before;
      V.q28Ts=!((state.aiStudyTs||{})[q.correct]);
      const p2=aiTodayPicks(); V.q28Next=p2.indexOf(q.correct)===0;
      V.q28Wrong=wrong!==q.correctOpt;
    }
  }catch(e){ V.t28Err=e.name+': '+e.message; }
  try{
    state.settings={gistToken:'TK',gistId:'GID123',encPass:'PW',readGoal:9,reminderHour:7,actFactor:1.65};
    mergeState({settings:{readGoal:5,reminderHour:21}});
    V.cfgId=state.settings.gistId; V.cfgGoal=state.settings.readGoal; V.cfgHour=state.settings.reminderHour;
    V.cfgToken=state.settings.gistToken; V.cfgPass=state.settings.encPass; V.cfgAct=state.settings.actFactor;
  }catch(e){ V.cfgErr=e.name+': '+e.message; }
  aiTermIdxList=oList; aiRerender=oRerender; save=oSave; toast=oToast; aiCheckRound=oCheck; renderModule=oRenderModule;
  // T60-T62：轮次基线幂等（老用户 +1 / 重复不加 / 新设备不加）
  try{
    const legacy={aiPass1:[1,2], aiMastered:[1,2], aiStudy:{}, aiReviewRound:0};
    V.b60First=aiEnsureRoundBaseline(legacy); V.b60Round=legacy.aiReviewRound; V.b60Mark=legacy.aiRoundBaselineV2;
    V.b61Again=aiEnsureRoundBaseline(legacy); V.b61Round=legacy.aiReviewRound;
    const fresh={aiPass1:[], aiMastered:[], aiStudy:{}, aiReviewRound:0};
    V.b62First=aiEnsureRoundBaseline(fresh); V.b62Round=fresh.aiReviewRound; V.b62Mark=fresh.aiRoundBaselineV2;
  }catch(e){ V.t60Err=e.name+': '+e.message; }
  // T51：标题「本轮已完成 X/N 词」随本轮遍数变化
  try{
    state.aiRoundStudy={0:3,1:3}; state.aiReviewRound=1;
    V.titleHtml=aiLayerProgressHtml();
  }catch(e){ V.t51Err=e.name+': '+e.message; }
  // T63：跨端合并基线标记取 max，旧端数据不把已完成基线复活再加一次
  try{
    state.aiReviewRound=1; state.aiRoundBaselineV2=1;
    mergeState({aiReviewRound:0, aiRoundBaselineV2:0});
    V.mBaseRound=state.aiReviewRound; V.mBaseMark=state.aiRoundBaselineV2;
  }catch(e){ V.t63Err=e.name+': '+e.message; }
  // T65：真实 load() 路径下基线立即落盘，重复启动不重复 +1
  try{
    const base=defaultState();
    base.aiRoundBaselineV2=0; base.aiPass1=[1,2]; base.aiMastered=[1,2]; base.aiReviewRound=0;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
    const s1=load(); V.ld1=s1.aiReviewRound; V.ldMark1=s1.aiRoundBaselineV2;
    const raw1=JSON.parse(localStorage.getItem(STORAGE_KEY)); V.ldPersist=raw1.aiRoundBaselineV2;
    const s2=load(); V.ld2=s2.aiReviewRound;
  }catch(e){ V.t65Err=e.name+': '+e.message; }
  globalThis.__V7=V;
})(); }catch(e){ globalThis.__V7ERR=e.name+': '+e.message; }
`;
  // v2026-11-12c 首页精简行为级校验：真正执行 renderHome / homeReviewHtml / renderMonthly，
  // 而不只是查字符串在不在。覆盖空态、部分数据、老数据缺轮数、200 天历史不撑长首页。
  const homeScript = `
;globalThis.__HOMEERR=null;
;try{ (function(){
  const H={};
  const oGet=document.getElementById;
  const el=document.createElement('div');
  document.getElementById=function(id){ return id==='main'?el:oGet(id); };
  try{
    state.modules={}; state.aiDaily={}; state.aiStudyTs={}; state.aiReviewRound=0;
    state.readingFinished=[]; state.readDaily={}; state.readPages={};
    state.settings=Object.assign({}, state.settings||{}, {goal:{}});
    H.empty=homeReviewHtml();
    H.rateEmpty=[checkRate(7).rate, checkRate(30).rate];
    renderHome(); H.emptyHome=el.innerHTML;
  }catch(e){ H.emptyErr=e.name+': '+e.message; }
  try{
    state.modules.mana={records:{}}; state.modules.mana.records[today()]={done:true,weight:60};
    delete state.aiReviewRound;
    H.partial=homeReviewHtml();
    H.rateP=[checkRate(7).rate, checkRate(30).rate];
    renderHome(); H.partialHome=el.innerHTML;
  }catch(e){ H.partialErr=e.name+': '+e.message; }
  try{
    state.modules.mana={records:{}};
    for(let i=0;i<200;i++) state.modules.mana.records[addDays(today(),-i)]={done:true,weight:60,exercises:[],meals:{}};
    renderHome(); H.long=el.innerHTML;
    H.lenDiff=Math.abs(H.long.length-(H.partialHome||'').length);
    H.manaHistory=typeof manaHistoryHtml==='function' ? manaHistoryHtml().length : -1;
    H.recent=typeof recentCheckinsHtml==='function' ? recentCheckinsHtml('mana').length : -1;
  }catch(e){ H.longErr=e.name+': '+e.message; }
  try{
    renderMonthly(); H.monthly=el.innerHTML;
  }catch(e){ H.monthlyErr=e.name+': '+e.message; }
  document.getElementById=oGet;
  globalThis.__HOME=H;
})(); }catch(e){ globalThis.__HOMEERR=e.name+': '+e.message; }
`;
  // v2026-11-12d 体重页 P2 行为级校验：实跑 renderMana / renderMonthly / setManaTrend / closeSettings
  const p2Script = `
;globalThis.__P2ERR=null;
;try{ (function(){
  const P={};
  const oGet=document.getElementById;
  const el=document.createElement('div');
  const mk=(id)=>({ id:id||'', innerHTML:'', value:'', checked:false, textContent:'',
    style:{}, className:'', classList:{add(){},remove(){}},
    appendChild(){}, remove(){}, setAttribute(){}, getAttribute(){return null;}, addEventListener(){} });
  const nodes={main:el};
  document.getElementById=function(id){ if(!nodes[id]) nodes[id]=mk(id); return nodes[id]; };
  const emptyMeals=()=>({breakfast:[],lunch:[],snack:[],dinner:[]});
  try{
    state.modules={mana:{records:{}}, ielts:{records:{}}, reading:{records:{}}};
    state.settings=Object.assign({}, state.settings||{}, {goal:{weight:null,bodyFat:null,ielts:null}, autoEncrypt:false, encPass:''});
    state.readDaily={}; state.readPages={}; state.readingFinished=[];
    const ym=currentMonthKey();
    [['01',60,29.8],['05',59.5,29.2],['28',59,28.6]].forEach(function(a){
      state.modules.mana.records[ym+'-'+a[0]]={done:true,weight:a[1],bodyFat:a[2],exercises:[],meals:emptyMeals(),note:''};
    });
    P.series=manaTrendSeries().length;
    P.bf=bodyFatSeries(ym).map(function(p){return p.bf;}).join(',');
    renderMonthly(); P.monthly=el.innerHTML;
    // 补足能量域数据，让 7 日均卡与 8 周折线都能渲染，才能验证完整顺序
    for(let k=0;k<8;k++){
      const d=addDays(today(), -(k*7+1));
      const r=state.modules.mana.records[d]||{done:true,exercises:[],meals:emptyMeals(),note:''};
      r.weight=60+k*0.1; r.bodyFat=29;
      r.meals.breakfast=[{n:'测试餐',k:500,qty:1}];
      r.exercises=[{n:'测试运动',kcal:200}];
      state.modules.mana.records[d]=r;
    }
    renderMana(); P.mana=el.innerHTML;
    P.firstCard=(P.mana.split('<div class="dcard">')[1]||'').split('<div class="dcard">')[0];
  }catch(e){ P.baseErr=e.name+': '+e.message; }
  try{
    const keys=['⚖️ 记录今日身体指标','🍽️ 饮食（输入即算卡路里）',
      '🏃 运动（输入即算卡路里','📊 今日热量结算',
      '📈 趋势分析','⚖️ 体重趋势与能量收支','📈 近 8 周摄入','🏋️ 训练打卡周视图','📅 历史回顾'];
    P.order=keys.map(function(k){return (P.mana||'').indexOf(k);});
    P.removed=['本周晚餐三选一','🍽️ 今日饮食指南','🏋️ 训练计划（下班后）','🍚 晚餐正经饭 · 统计'].map(function(k){return (P.mana||'').indexOf(k);});
    P.kept=['🎬 本周放纵额度','本周额度','用掉','补记历史'].map(function(k){return (P.mana||'').indexOf(k);});
    P.titleCount=(P.mana||'').split('🎬 本周放纵额度').length-1;
  }catch(e){ P.orderErr=e.name+': '+e.message; }
  try{
    let renders=0; const oRender=render;
    render=function(){ renders++; };
    setManaTrend('bodyFat');
    P.bDisp=nodes['manaTrendB']?nodes['manaTrendB'].style.display:'?';
    P.wDisp=nodes['manaTrendW']?nodes['manaTrendW'].style.display:'?';
    P.bBtn=nodes['manaTrendBtnB']?nodes['manaTrendBtnB'].className:'?';
    setManaTrend('weight');
    render=oRender; P.renders=renders;
  }catch(e){ P.switchErr=e.name+': '+e.message; }
  try{
    const ym=currentMonthKey();
    state.modules.mana.records={};
    state.modules.mana.records[ym+'-03']={done:true,weight:60,bodyFat:29.8,exercises:[],meals:emptyMeals(),note:''};
    renderMonthly(); P.oneBf=el.innerHTML;
    state.modules.mana.records={};
    renderMonthly(); P.zeroBf=el.innerHTML;
    const r={};
    r[ym+'-02']={done:true,weight:60,bodyFat:'',exercises:[],meals:emptyMeals(),note:''};
    r[ym+'-03']={done:true,weight:60,bodyFat:'abc',exercises:[],meals:emptyMeals(),note:''};
    r[ym+'-04']={done:true,weight:60,bodyFat:null,exercises:[],meals:emptyMeals(),note:''};
    r[ym+'-05']={done:true,weight:60,bodyFat:28.6,exercises:[],meals:emptyMeals(),note:''};
    state.modules.mana.records=r; P.dirty=bodyFatSeries(ym).length;
  }catch(e){ P.bfEdgeErr=e.name+': '+e.message; }
  try{
    const oSave=save, oR=render, oT=toast;
    save=function(){}; render=function(){}; toast=function(){};
    const vals={setGoalWeight:'60',setGoalBodyFat:'28',setGoalIelts:'6.5',setReadGoal:'5',
      setReminderHour:'21',setRemind:'on',setActFactor:'1.40',setBmrFormula:'mifflin'};
    const oGet2=document.getElementById;
    document.getElementById=function(id){ const n=mk(id); n.value=(vals[id]!=null)?vals[id]:''; n.checked=false; return n; };
    state.settings.goal={weight:null,bodyFat:null,ielts:null};
    closeSettings();
    P.goalBf=state.settings.goal.bodyFat; P.goalW=state.settings.goal.weight;
    document.getElementById=oGet2; save=oSave; render=oR; toast=oT;
  }catch(e){ P.settingsErr=e.name+': '+e.message; }
  try{
    const oS=save, oR=renderMana, oT=toast;
    save=function(){}; renderMana=function(){}; toast=function(){};
    const bvals={weightInput:'60.5',bodyFatInput:'28.0',bmiInput:'',bmrInput:''};
    const oGet3=document.getElementById;
    document.getElementById=function(id){ const n=mk(id); n.value=(bvals[id]!=null)?bvals[id]:''; return n; };
    bodyFieldsManual=false; saveBody();
    P.savedW=manaToday().weight; P.savedBf=manaToday().bodyFat;
    document.getElementById=oGet3; save=oS; renderMana=oR; toast=oT;
  }catch(e){ P.saveErr=e.name+': '+e.message; }
  document.getElementById=oGet;
  globalThis.__P2=P;
})(); }catch(e){ globalThis.__P2ERR=e.name+': '+e.message; }
`;
  // ===== P1 行为级：正式备份保留 Gist ID，落盘副本/旧快照全量脱敏 =====
  const p1Script = `
;globalThis.__P1ERR=null;
;try{ (function(){
  const P={};
  state.settings.gistToken='P1_PAT_X'; state.settings.gistId='P1_GIST_X'; state.settings.encPass='P1_PASS_X';
  try{ P.backup=serializeBackup({stripSecrets:true,pretty:false}); }catch(e){ P.backupErr=e.name+': '+e.message; }
  try{ P.full=JSON.stringify(purgeSecrets(JSON.parse(JSON.stringify(state)),true)); }catch(e){ P.fullErr=e.name+': '+e.message; }
  try{ const old={settings:{gistToken:'OLD_PAT_X',gistId:'OLD_GIST_X',encPass:'OLD_PASS_X'},notes:[{title:'keep-me'}]};
        P.snap=JSON.stringify(purgeSecrets(JSON.parse(JSON.stringify(old)),true)); }catch(e){ P.snapErr=e.name+': '+e.message; }
  globalThis.__P1=P;
})(); }catch(e){ globalThis.__P1ERR=e.name+': '+e.message; }
`;
  // ===== P2 行为级：老设备静默迁移 / 幂等 / 失败重试 / 主存损坏 / 清空语义 =====
  const credsScript = `
;globalThis.__CERR=null;
;try{ (function(){
  const C={};
  const KEY='qi_workbench_v2', CK='qi_wb_creds', MK='qi_wb_creds_v1';
  const old=defaultState();
  old.settings.gistToken='OLD_PAT_123'; old.settings.gistId='OLD_GIST_456'; old.settings.encPass='OLD_PASS_789';
  old.settings.reminderHour=22; old.notes=[{title:'keep-note'}];
  // ① 老设备首次升级
  localStorage.setItem(KEY, JSON.stringify(old)); localStorage.removeItem(CK); localStorage.removeItem(MK);
  const s1=load();
  C.v1={t:s1.settings.gistToken,g:s1.settings.gistId,p:s1.settings.encPass,h:s1.settings.reminderHour};
  C.main1=localStorage.getItem(KEY); C.creds1=localStorage.getItem(CK); C.mark1=localStorage.getItem(MK);
  const m1=JSON.parse(C.main1);
  C.biz1=(m1.notes.length===1 && m1.notes[0].title==='keep-note' && m1.settings.reminderHour===22);
  // ② 再打开一次（幂等）
  const s2=load();
  C.v2={t:s2.settings.gistToken,g:s2.settings.gistId,p:s2.settings.encPass};
  C.mark2=localStorage.getItem(MK); C.main2=localStorage.getItem(KEY);
  // ③ 改任意设置后 save()
  state=s2; state.settings.reminderHour=21; save();
  C.main3=localStorage.getItem(KEY); C.creds3=localStorage.getItem(CK);
  C.afterSave=(state.settings.gistToken==='OLD_PAT_123');
  // ④ 清空凭证（设置页清空输入框）语义保持不变
  state.settings.gistToken=''; save();
  C.cleared=localStorage.getItem(CK);
  const s4=load(); C.v4=s4.settings.gistToken;
  // ⑤ 迁移中途失败：主存写入抛错 → 标记不写、原主存保留、下次重试
  localStorage.setItem(KEY, JSON.stringify(old)); localStorage.removeItem(MK); localStorage.removeItem(CK);
  const origSet=localStorage.setItem;
  localStorage.setItem=function(k,v){ if(k===KEY) throw new Error('quota'); return origSet(k,v); };
  load();
  localStorage.setItem=origSet;
  C.failMain=localStorage.getItem(KEY); C.failMark=localStorage.getItem(MK); C.failCreds=localStorage.getItem(CK);
  const s6=load(); C.retryMark=localStorage.getItem(MK); C.retryV=s6.settings.gistToken;
  // ⑥ 主存损坏：凭证仍从独立键恢复，不要求重填
  localStorage.setItem(KEY,'{broken-json');
  const s7=load();
  C.brokenV={t:s7.settings.gistToken,g:s7.settings.gistId,p:s7.settings.encPass};
  // ⑦ P4 写空保护：冷启动内存三项为空时，不得把已有独立键写成全空，且回灌内存
  localStorage.setItem(KEY, JSON.stringify(old));
  localStorage.setItem(CK, JSON.stringify({gistToken:'KEEP_PAT',gistId:'KEEP_GIST',encPass:'KEEP_PASS'}));
  localStorage.setItem(MK,'1');
  const s8=load(); state=s8;
  state.settings.gistToken=''; state.settings.gistId=''; state.settings.encPass='';
  save();
  C.guard=localStorage.getItem(CK); C.guardBack=state.settings.gistToken;
  C.guardMain=localStorage.getItem(KEY);
  globalThis.__C=C;
})(); }catch(e){ globalThis.__CERR=e.name+': '+e.message; }
`;
  // ===== P3 行为级：4 处用户自由文本改 data-* 传参，实跑渲染 + 模拟点击验语义不变 =====
  const p3Script = `
;globalThis.__P3ERR=null;
;try{ (function(){
  const P={};
  const BAD = "a');alert(1);//<b>&" + '"';
  const dec = s => String(s).replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const els={};
  const mk = id => (els[id] = els[id] || {id:id,value:'',innerHTML:'',style:{},className:'',dataset:{},focus(){},setAttribute(){},getAttribute(){return null;}});
  const origGet=document.getElementById;
  document.getElementById = id => mk(id);
  const origSave=save, origRender=render, origOutputsAll=outputsAll, origOutTags=allOutTags,
        origAllEx=allExercises, origAllFoods=allFoods, origPreviewEx=previewEx,
        origPreviewFood=previewFood, origStats=outputStats;
  save=()=>{}; render=()=>{};
  state=defaultState();
  allOutTags=()=>[BAD];
  outputsAll=()=>[{id:'p3',src:'news',ds:today(),ts:1,text:'p3-text',tag:BAD}];
  outputStats=()=>({total:1,week:1,tagged:1});
  allExercises=()=>[{n:BAD,met:5}];
  allFoods=()=>[{n:BAD,k:100,u:'份'}];
  previewEx=()=>{}; previewFood=()=>{};
  try{
    P.take = takeawayHtml('reading');
    renderOutputs(); P.out = els['main'].innerHTML;
    mk('exText').value='a'; suggestExercise(); P.ex = els['exSug'].innerHTML;
    mk('food_dinner').value='a'; suggestFood('dinner'); P.food = els['foodSug_dinner'].innerHTML;
  }catch(e){ P.renderErr=e.name+': '+e.message; }
  const attr = (h,name) => { const i=String(h).indexOf('data-'+name+'="'); if(i<0) return null; const s=i+name.length+7; const j=String(h).indexOf('"',s); return dec(String(h).slice(s,j)); };
  try{
    P.takeT=attr(P.take,'t'); P.takeKind=attr(P.take,'kind');
    P.outT=attr(P.out,'t'); P.exN=attr(P.ex,'n');
    P.foodN=attr(P.food,'n'); P.foodMeal=attr(P.food,'meal');
    takeawayPick(P.takeKind,P.takeT);
    P.picked=(rec('reading')[today()]||{}).takeTag;
    setOutTag(P.outT); P.tagState=_outTag;
    fillExercise(P.exN); P.exVal=els['exText'].value;
    fillFood(P.foodMeal,P.foodN); P.foodVal=els['food_dinner'].value;
  }catch(e){ P.clickErr=e.name+': '+e.message; }
  save=origSave; render=origRender; outputsAll=origOutputsAll; allOutTags=origOutTags;
  allExercises=origAllEx; allFoods=origAllFoods; previewEx=origPreviewEx;
  previewFood=origPreviewFood; outputStats=origStats; document.getElementById=origGet;
  globalThis.__P3=P;
})(); }catch(e){ globalThis.__P3ERR=e.name+': '+e.message; }
`;
  // ===== 饮食录入行为级：数字带 g/ml 单位绝不乘份数（v2026-11-18a 回归锁） =====
  const foodScript = `
;globalThis.__FERR=null;
;try{ (function(){
  const F={};
  try{
    state=defaultState();
    F.g=matchFood('50g鸡胸肉');        // 修复点：带 g 单位绝不当份数乘
    F.gPre=matchFood('鸡胸肉 50g');    // 修复点：单位在食物名后同理
    F.ml=matchFood('牛奶300ml');       // ml 按 250ml 基准换算
    F.half=matchFood('酸奶0.5');       // 原行为回归：小数=份数
    F.kcal=matchFood('米饭 300');      // 原行为回归：≥10 直接热量
    F.cnt=matchFood('2个鸡蛋');        // 原行为回归：中文量词份数
    F.noml=matchFood('可乐330ml');     // 单位与库基准一致 → 1 份
    F.nut=matchFood('坚果60g');        // u=30g → 2 份
    F.custom=matchFood('蛋白粉 120');  // 自定义食物路径
    F.greek=matchFood('希腊酸奶 50g'); // 长名食物优先匹配
  }catch(e){ F.err=e.name+': '+e.message; }
  globalThis.__F=F;
})(); }catch(e){ globalThis.__FERR=e.name+': '+e.message; }
`;
  // ===== 自定义基准迁移行为级（v2026-11-18b）：脏名字入库迁移 + 幂等 + 换算 =====
  const migrateScript = `
;globalThis.__MERR=null;
;try{ (function(){
  const M={};
  try{
    const s={customFoods:[{n:'腰果42g',k:250,u:''}],customExercises:[{n:'椭圆机42分钟',k:250}]};
    migrateCustomEntries(s);
    M.food0=s.customFoods[0]; M.ex0=s.customExercises[0];
    const snapshot=JSON.stringify(s);
    migrateCustomEntries(s); M.idempotent=(JSON.stringify(s)===snapshot);
    state=defaultState(); state.customFoods=s.customFoods; state.customExercises=s.customExercises;
    M.g=matchFood('腰果42g'); M.g84=matchFood('腰果 84g');
    M.e42=matchExercise('椭圆机 42分钟'); M.e84=matchExercise('椭圆机 84分钟'); M.eKc=matchExercise('椭圆机 250大卡');
    // T21：脏条目残留防御（用户手机上报的 10500 bug）
    state.customFoods=[{n:'腰果42g',k:250,u:''},{n:'腰果',k:595,u:'100g'}];
    M.dirtyFood=matchFood('腰果42g');                       // 必须 250，不乘 42
    state.customExercises=[{n:'椭圆机42分钟',k:250,u:''}];
    M.dirtyEx=matchExercise('椭圆机42分钟');                // 带空格脏名也要 250
    M.dirtyExSp=matchExercise('椭圆机 42分钟');
    // T21：按克/毫升换算展示实际数量（腰果50g → shownAmt=50g，不再 ×0.5）
    state.customFoods=[{n:'腰果',k:595,u:'100g'}];
    M.shown=matchFood('腰果50g'); M.shownMl=matchFood('牛奶300ml');
    // T21：显式热量混写优先 + 名字清洗
    M.mixKcal=matchFood('腰果42g300kcal');                  // 必须 300
    // T21：边界——按克食物整数不当份数、负数、中文量词
    M.intQty=matchFood('腰果 2'); M.neg=matchFood('腰果-5g'); M.cnQty=matchFood('腰果 12个');
    // T21：迁移非法基准（腰果0g）不得产生 null
    const badS={customFoods:[{n:'腰果0g',k:250,u:''}]}; migrateCustomEntries(badS);
    M.badMigrate=badS.customFoods[0];
    // T26：运动默认时长后置与估算备注（v18d 重放）——按次固定不补 30、内置补 30 打 estMin、真填时长无标记
    state.customExercises=[{n:'热身',k:25,u:''}];
    M.ePer=matchExercise('热身'); M.ePerKc=matchExercise('热身 25kcal');
    state.customExercises=[];
    M.eBuiltin=matchExercise('跑步'); M.eBuiltinMin=matchExercise('跑步 40分钟');
    state.customExercises=[{n:'椭圆机',k:5.95,u:'分钟'}];
    M.ePerMin=matchExercise('椭圆机');
  }catch(e){ M.err=e.name+': '+e.message; }
  globalThis.__M=M;
})(); }catch(e){ globalThis.__MERR=e.name+': '+e.message; }
`;
  // ===== 力量明细行为级（v2026-12-04）：可选字段 / 不进热量 / 自动展开 / 有氧不发字段 =====
  const strengthScript = `
;globalThis.__SERR=null;
;try{ (function(){
  const S={};
  try{
    state=defaultState();
    // 1) 判定：库内力量动作 vs 有氧/操课
    S.pull = isStrengthEx({n:'绳索面拉'});
    S.row  = isStrengthEx({n:'坐姿绳索划船'});
    S.squat= isStrengthEx({n:'负重深蹲'});
    S.run  = isStrengthEx({n:'跑步'});
    S.zumba= isStrengthEx({n:'跳舞'});
    // 2) 热量不受明细影响：同一输入，mt 的 kcal 恒定
    const w=effectiveWeight();
    S.kcalPlain = matchExercise('绳索面拉 30分钟').kcal;
    S.kcalExpect = Math.round(3.5*w*30/60);
    // 3) 明细字段读写：readStrength 从 mock DOM 取值，attachStrength 附加到最后一条
    const els={strSets:null,strReps:null,strWt:null};
    const mkIn=v=>({value:v});
    els.strSets=mkIn('4'); els.strReps=mkIn('15'); els.strWt=mkIn('15');
    const origGet=document.getElementById;
    document.getElementById=function(id){ return (id in els)?els[id]:origGet(id); };
    strMode='auto';
    const rec={n:'绳索面拉',min:30,kcal:S.kcalPlain};
    attachStrength(rec);
    S.rec=rec;
    // 空明细不写字段
    els.strSets=mkIn(''); els.strReps=mkIn(''); els.strWt=mkIn('');
    strMode='auto';
    const rec2={n:'坐姿绳索划船',min:30,kcal:200};
    attachStrength(rec2);
    S.rec2=rec2;
    // 有氧路径：strMode=none，即使 DOM 有值也不附加
    els.strSets=mkIn('4'); els.strReps=mkIn('15'); els.strWt=mkIn('15');
    strMode='none';
    const rec3={n:'跑步',min:30,kcal:300};
    attachStrength(rec3);
    S.rec3=rec3;
    document.getElementById=origGet;
    // 4) 回显格式
    S.label1=strengthDetailStr({sets:4,reps:15,wt:15});
    S.label2=strengthDetailStr({sets:4});
    S.label3=strengthDetailStr({});
    // 5) 历史记录缺字段不报错
    S.labelOld=strengthDetailStr({n:'跑步',min:30,kcal:300});
  }catch(e){ S.err=e.name+': '+e.message; }
  globalThis.__S=S;
})(); }catch(e){ globalThis.__SERR=e.name+': '+e.message; }
`;
  // ===== 晚餐正经饭模块行为级（v2026-11-24a）：三态 / 取消勾选 / 晚型 fallback / 备注裁剪 / 统计 =====
  const dinnerScript = `
;globalThis.__DERR=null;
;try{ (function(){
  const D={};
  try{
    const td=today();
    // 三态切换：点✓→达标，再点✓取消→未填；点✗→未达标，再点✗取消→未填
    state=defaultState();
    D.blank=dinnerState(manaToday());
    setDinnerOk('ok');  D.afterOk=dinnerState(manaToday());
    setDinnerOk('ok');  D.afterCancelOk=dinnerState(manaToday());
    setDinnerOk('no');  D.afterNo=dinnerState(manaToday());
    setDinnerOk('no');  D.afterCancelNo=dinnerState(manaToday());
    D.ts=manaToday().ts;
    // 晚型四档 + 非法 fallback
    D.ntTypes=DINNER_NIGHT_TYPES.join(',');
    const tt=manaToday(); tt.nightType='__evil__'; D.ntBad=nightTypeOf(tt);
    // 备注裁剪到 50 字
    setNightNote('x'.repeat(60)); D.noteLen=manaToday().nightNote.length;
    // 近 30 天统计：达标 2 天(1000/1400) / 未达标 1 天(2000) / 未填 1 天(3000)
    state=defaultState(); const r=rec('mana');
    const mk=(d,v,k)=>{ r[d]={meals:{breakfast:[],lunch:[],snack:[],dinner:k!=null?[{n:'x',k}]:[]}}; if(v!==undefined) r[d].dinnerOk=v; };
    mk(addDays(td,-1),true,1000); mk(addDays(td,-2),true,1400);
    mk(addDays(td,-3),false,2000); mk(addDays(td,-4),undefined,3000);
    const st=calcDinnerStats();
    D.okN=st.okN; D.noN=st.noN; D.okKcal=st.okKcal; D.noKcal=st.noKcal;
    // v2026-12-02a：分母=本周已过自然天数，未填按未达标计
    state=defaultState(); rec('mana')[td]={dinnerOk:true};
    const w=calcDinnerStats(); D.weekFilled=w.weekFilled; D.weekRate=w.weekRate;
    D.weekDays=w.weekDays; D.expectedDays=(new Date(td+'T00:00:00').getDay()+6)%7+1;
    // 本周一二✓、周三(今天)✗：分母仍自然天数、分子2；未填不进分子
    state=defaultState(); const rw=rec('mana');
    const dow=(new Date(td+'T00:00:00').getDay()+6)%7;
    if(dow>=1) rw[addDays(td,-dow)]={dinnerOk:true};
    if(dow>=2) rw[addDays(td,-dow+1)]={dinnerOk:true};
    rw[td]={dinnerOk:false};
    const w2=calcDinnerStats(); D.weekOk2=w2.weekOk; D.weekDays2=w2.weekDays; D.weekRate2=w2.weekRate;
    // 最长连续未达标：3 天
    state=defaultState(); const r2=rec('mana');
    [1,2,3].forEach(i=>{ r2[addDays(td,-i)]={dinnerOk:false}; });
    D.streak=calcDinnerStats().maxStreak;
    // 空态与打卡区 HTML
    state=defaultState();
    D.emptyHtml=''; D.noStatsFn=(typeof dinnerStatsHtml!=='function');
    // 设成独处晚型，验证「今晚这顿」+「防今晚爆食」两组都出现
    manaToday().nightType='alone';
    D.blockHtml=dinnerBlockHtml();
    // v2026-12-02a：原因 → 产出池联动 + 历史迁移幂等
    state=defaultState();
    setNightNote('  今天点了外卖  ');
    D.noteOut=(state.outputs||[]).filter(o=>o.src==='dinner'&&o.ds===td).map(o=>o.text);
    D.noteTrim=(D.noteOut[0]==='今天点了外卖');
    setNightNote('');
    D.noteOutCleared=(state.outputs||[]).some(o=>o.src==='dinner'&&o.ds===td);
    // 历史迁移：老记录有 nightNote 但无产出 → 迁移一次；再跑一次不重复
    state=defaultState();
    rec('mana')[addDays(td,-6)]={nightNote:'那天赶路没吃上'};
    rec('mana')[addDays(td,-5)]={nightNote:''};
    migrateDinnerNotesToOutputs(state);
    D.migN=(state.outputs||[]).filter(o=>o.src==='dinner').length;
    migrateDinnerNotesToOutputs(state);
    D.migIdem=(state.outputs||[]).filter(o=>o.src==='dinner').length;
    // v2026-12-02a：补记录 —— 单日指定日期 / 拒绝未来 / 批量只补未填不覆盖
    state=defaultState();
    const d1=addDays(td,-3);
    setDinnerOkOn(d1,'ok'); setNightNoteOn(d1,'补记的原因');
    D.mkOk=dinnerState(rec('mana')[d1]);
    D.mkReason=(state.outputs||[]).filter(o=>o.src==='dinner'&&o.ds===d1).map(o=>o.text);
    D.mkFuture=setDinnerOkOn(addDays(td,1),'ok');
    D.mkFutureNote=setNightNoteOn(addDays(td,1),'x');
    // 批量：本周一起到今天，中间某天已 ✗ 应保留
    state=defaultState();
    const mon=addDays(td,-dow);
    const skipDay=addDays(mon,1);
    rec('mana')[skipDay]={dinnerOk:false,ts:1};
    D.batchN=batchDinnerOk(mon, td);
    D.batchSkip=dinnerState(rec('mana')[skipDay]);
    D.batchMon=dinnerState(rec('mana')[mon]);
    D.batchFuture=batchDinnerOk(addDays(td,-1), addDays(td,2));
    // v2026-12-02b：合法区间但全部已填 → 明确 toast，不再静默「点了没反应」
    state=defaultState();
    const filledDay=addDays(td,-1);
    rec('mana')[filledDay]={dinnerOk:true,ts:1};
    const _toast=toast; let captured='';
    toast=function(m){ captured=m; };
    D.nAllFilled=batchDinnerOk(filledDay, filledDay);
    toast=_toast;
    D.allFilledToast=captured;
    // v2026-12-04：雅思补卡映射 + 口径修复（纯数据层，避开 DOM 输入依赖）
    state=defaultState();
    const imDate1=addDays(td,-3);
    const imenu1=ieltsMenuEnsureOn(imDate1);
    imenu1.picks=[1,6]; imenu1.done[1]=true; imenu1.done[6]=true;
    ieltsPartsSyncOn(imDate1,1); ieltsPartsSyncOn(imDate1,6); syncIeltsDone(imDate1);
    const imRec1=rec('ielts')[imDate1];
    D.imPicks=imenu1.picks.slice(); D.imDone=!!imRec1.done; D.imWeek=ieltsMenuWeekDone(imDate1); D.imTop=isDone('ielts',imDate1);
    const imParts1=imRec1.parts||{};
    D.imParts={l:!!(imParts1.listening&&imParts1.listening.done), r:!!(imParts1.reading&&imParts1.reading.done), s:!!(imParts1.speaking&&imParts1.speaking.done)};
    // 单词项无 tag → 不写 parts
    const imDate2=addDays(td,-4);
    const imenu2=ieltsMenuEnsureOn(imDate2);
    imenu2.picks=[10]; imenu2.done[10]=true; ieltsPartsSyncOn(imDate2,10); syncIeltsDone(imDate2);
    D.imWordNoParts=Object.keys(rec('ielts')[imDate2].parts||{}).length;
    // 历史分叉：r.done=false 但 picks 已全 done → 迁移修正且幂等
    state=defaultState();
    const imFixDate=addDays(td,-2);
    rec('ielts')[imFixDate]={menu:{picks:[1],done:{1:true},notes:{}},done:false,ts:1};
    D.imBefore={top:isDone('ielts',imFixDate), week:ieltsMenuWeekDone(imFixDate)};
    D.imFixed=migrateIeltsDoneFlags(state);
    D.imAfter={top:isDone('ielts',imFixDate), week:ieltsMenuWeekDone(imFixDate)};
    D.imFixedAgain=migrateIeltsDoneFlags(state);
    D.imMenuLen=IELTS_MENU.length; D.imCatLen=IELTS_MENU_CATS.length;
    // v2026-12-23 T33：补卡口径与周视图统一（有 picks 未 done 可补 / 已完成拒绝）
    state=defaultState();
    const mkDate=addDays(td,-1);
    const mkMenu=ieltsMenuEnsureOn(mkDate);
    mkMenu.picks=[1,6]; mkMenu.done[1]=true; mkMenu.notes[1]='原有笔记';
    syncIeltsDone(mkDate);
    D.mkBefore={week:ieltsMenuWeekDone(mkDate), top:isDone('ielts',mkDate)};
    const mkVals={imDate:mkDate, imNote:'补勾笔记', imStart:mkDate, imEnd:mkDate, imFallback:'10'};
    const mkOg=document.getElementById;
    document.getElementById=function(id){
      if(id==='sheet') return {dataset:{imPicks:'[6]'}};
      if(id in mkVals) return {value:mkVals[id]};
      return mkOg(id);
    };
    const mkOToast=globalThis.toast, mkOClose=globalThis.closeSheet, mkOSave=globalThis.save;
    const mkORM=globalThis.renderModule, mkOR=globalThis.render, mkORMth=globalThis.renderMonthly;
    let mkToast='';
    globalThis.toast=function(m){ mkToast=m; };
    globalThis.closeSheet=function(){}; globalThis.save=function(){};
    globalThis.renderModule=function(){}; globalThis.render=function(){}; globalThis.renderMonthly=function(){};
    doIeltsMakeup();
    const mkR=rec('ielts')[mkDate];
    D.mkAfter={
      week:ieltsMenuWeekDone(mkDate), top:isDone('ielts',mkDate),
      picks:mkMenu.picks.slice(), done6:!!mkMenu.done[6],
      note1:(mkMenu.notes||{})[1]||'', note6:(mkMenu.notes||{})[6]||'',
      partsR:!!(mkR.parts&&mkR.parts.reading&&mkR.parts.reading.done), toast:mkToast
    };
    mkToast='';
    doIeltsMakeup();
    D.mkReject={toast:mkToast, note1:(mkMenu.notes||{})[1]||''};
    // 批量：已完成日跳过 / 有 picks 未 done 补勾已选项 / 空白日补保底项
    state=defaultState();
    const bDone=addDays(td,-5), bHalf=addDays(td,-4), bBlank=addDays(td,-3);
    rec('ielts')[bDone]={menu:{picks:[1],done:{1:true},notes:{1:'原笔记'}},done:true,ts:1};
    rec('ielts')[bHalf]={menu:{picks:[6,3],done:{},notes:{6:'半途笔记'}},done:false,ts:1};
    mkVals.imStart=bDone; mkVals.imEnd=bBlank; mkVals.imFallback='10';
    document.getElementById=function(id){
      if(id==='sheet') return {dataset:{imPicks:'[]'}};
      if(id in mkVals) return {value:mkVals[id]};
      return mkOg(id);
    };
    mkToast='';
    doBatchIeltsMakeup();
    const bHalfR=rec('ielts')[bHalf], bBlankR=rec('ielts')[bBlank];
    D.mkBatch={
      doneNote:(rec('ielts')[bDone].menu.notes||{})[1]||'',
      halfPicks:(bHalfR.menu.picks||[]).slice(),
      halfWeek:ieltsMenuWeekDone(bHalf), halfTop:isDone('ielts',bHalf),
      halfNote:(bHalfR.menu.notes||{})[6]||'',
      halfPartsR:!!(bHalfR.parts&&bHalfR.parts.reading&&bHalfR.parts.reading.done),
      halfPartsS:!!(bHalfR.parts&&bHalfR.parts.speaking&&bHalfR.parts.speaking.done),
      blankPicks:(bBlankR.menu.picks||[]).slice(),
      blankWeek:ieltsMenuWeekDone(bBlank), blankTop:isDone('ielts',bBlank),
      toast:mkToast
    };
    globalThis.toast=mkOToast; globalThis.closeSheet=mkOClose; globalThis.save=mkOSave;
    globalThis.renderModule=mkORM; globalThis.render=mkOR; globalThis.renderMonthly=mkORMth;
    document.getElementById=mkOg;
  }catch(e){ D.err=e.name+': '+e.message; }
  globalThis.__D=D;
})(); }catch(e){ globalThis.__DERR=e.name+': '+e.message; }
`;
  const v2Script = `
;globalThis.__V2ERR=null;
;try{ (function(){
  const V={};
  try{
    const td=today();
    // ISO 周号：2026-11-24 属哪一周，格式 YYYY-Www；非法输入返回空
    V.wId=isoWeekId('2026-11-24');
    V.wBad=isoWeekId('bad-date');
    // 三选一整套已删除：UI / 编辑 / 数据读取函数均不存在
    V.menuDeleted=['nightMenuHtml','nightMenuList','menuEdit','menuDraftInput','saveNightMenu','setDinnerPlan']
      .every(k=>typeof globalThis[k]!=='function');
    // 额度：默认 0/1；用掉→used=true + 当天 freeMeal=true + 记日期；本周内撤销→两字段回退
    state=defaultState();
    V.useBefore=!!state.settings.freeMealUsed;
    useFreeMeal();
    V.useAfter=!!state.settings.freeMealUsed;
    V.freeDay=manaToday().freeMeal===true;
    V.freeDate=state.settings.freeMealDate===td;
    undoFreeMeal();
    V.undoAfter=!!state.settings.freeMealUsed;
    V.undoDay=manaToday().freeMeal===undefined;
    // 跨周重置：把 week 改旧，ensureFreeMealWeek 应重置
    state=defaultState();
    state.settings.freeMealWeek='2000-W01'; state.settings.freeMealUsed=true;
    ensureFreeMealWeek();
    V.weekReset=!state.settings.freeMealUsed && state.settings.freeMealWeek===isoWeekId(td);
    // 统计三项：构造近 30 天数据
    state=defaultState(); const rr=rec('mana');
    const mk=(d,kcal,free)=>{ rr[d]={meals:{breakfast:[],lunch:[],snack:[],dinner:kcal!=null?[{n:'x',k:kcal}]:[]}}; if(free) rr[d].freeMeal=true; };
    mk(addDays(td,-1),2200,true); mk(addDays(td,-2),2100,true);   // 2 个放纵日
    mk(addDays(td,-3),1600,false); mk(addDays(td,-4),1650,false); // 2 个普通日
    mk(addDays(td,-5),1700,false);
    const fs=calcFreeMealStats();
    V.freeAvg=fs.freeAvg; V.freeN=fs.freeN; V.normalAvg=fs.normalAvg; V.normalN=fs.normalN;
    V.weeks=fs.weeks.length;
    // 放纵后 3 天：-1 的 D+1~D+3 = 今天/-2/-3；-2 的 = -1/-2/-3 → 去重取有热量的
    V.afterN=fs.afterN; V.afterAvg=fs.afterAvg;
    V.statHtml=freeMealStatsHtml();
    // 空态：全空历史不应崩，显示 —
    state=defaultState();
    V.emptyStat=freeMealStatsHtml();
    V.menuEmpty='';
  }catch(e){ V.err=e.name+': '+e.message; }
  globalThis.__V2=V;
})(); }catch(e){ globalThis.__V2ERR=e.name+': '+e.message; }
`;
  const trainScript = `
;globalThis.__TRERR=null;
;try{ (function(){
  const R={};
  try{
    // 7 天计划标题与关键动作
    R.titles=[1,2,3,4,5,6,0].map(d=>TRAIN_PLAN[d].title).join('|');
    R.mon=TRAIN_PLAN[1].items.map(x=>x.n).join('|');
    R.tue=TRAIN_PLAN[2].items.map(x=>x.n).join('|');
    R.thu=TRAIN_PLAN[4].items.map(x=>x.n).join('|');
    R.fri=TRAIN_PLAN[5].items.map(x=>x.n).join('|');
    R.sat=TRAIN_PLAN[6].items.map(x=>x.n).join('|');
    R.wed=TRAIN_PLAN[3].items.map(x=>x.n).join('|');
    // 每天必做：腹压 9 + 盆底 5（周六是四选一含保底，单独看）
    R.dailyCore=[1,2,3,4,5,0].every(d=>{
      const s=TRAIN_PLAN[d].items.map(x=>x.n).join('|');
      return s.includes('腹压友好版 9') && s.includes('盆底肌 5');
    });
    // 站立拉伸：除周六外每天都有
    R.dailyStretch=[1,2,3,4,5,0].every(d=>TRAIN_PLAN[d].items.some(x=>x.n==='站立拉伸 10 分钟'));
    // met/min 合法：无 undefined / NaN
    R.metOk=[1,2,3,4,5,6,0].every(d=>TRAIN_PLAN[d].items.every(x=>typeof x.met==='number'&&x.met>0&&Number.isInteger(x.min)&&x.min>0));
    // 规则三组数量
    R.ruleCounts=TRAIN_RULES.general.length+'/'+TRAIN_RULES.daily.length+'/'+TRAIN_RULES.weekly.length;
    // 折叠区 HTML（默认收起，三组标题齐全）
    R.ruleHtml=trainRulesHtml();
    // 完整训练计划卡渲染（含打卡按钮 + 折叠区）
    R.planHtml=(typeof trainPlanHtml==='function')?trainPlanHtml():'';
    // 打卡函数仍可调用（不改变行为契约）
    state=defaultState();
    toggleTrainDone(); R.done=rec('mana')[today()].trainDone===true;
    toggleTrainDone(); R.undo=rec('mana')[today()].trainDone===false;
    toggleTrainSkip(); R.skip=rec('mana')[today()].trainSkip===true;
    // T25：运动库新增 5 个单动作
    const want={'坐姿弯举机':3.5,'髋外展机':3.5,'弹力带肩绕环':3,'招财猫':3,'站立拉伸':2.5};
    R.newMet=Object.keys(want).map(k=>{
      const hit=EXERCISES.filter(e=>e.n===k);
      return hit.length===1 && hit[0].met===want[k] ? k+'✓' : k+'✗'+(hit.length?'('+hit[0].met+')':'(缺)');
    }).join('|');
    // 不重名：库内每个新名字只出现一次
    R.noDup=Object.keys(want).every(k=>EXERCISES.filter(e=>e.n===k).length===1);
    // 模糊匹配命中（与 suggestExercise 同逻辑：name.includes(q)）
    R.fuzzy=['坐姿弯','髋外展','招财猫','弹力带','站立拉伸'].every(q=>EXERCISES.some(e=>e.n.includes(q)));
    // exKcal 用新 met 能算出正整数（体重取默认，时间 10 分钟）
    R.kcalOk=Object.keys(want).every(k=>{ const e=EXERCISES.find(x=>x.n===k); const v=Math.round((e.met*effectiveWeight()*10)/60); return Number.isInteger(v)&&v>0; });
    // 未误补「动态热身」组合串
    R.noCombo=!EXERCISES.some(e=>e.n==='动态热身');
  }catch(e){ R.err=e.name+': '+e.message; }
  globalThis.__TR=R;
})(); }catch(e){ globalThis.__TRERR=e.name+': '+e.message; }
`;
  // ===== 面试过期口径修复行为级（v2026-12-16a）=====
  const interviewScript = `
;globalThis.__IVERR=null;
;try{ (function(){
  const I={};
  try{
    const td=today(), past=addDays(td,-1), future=addDays(td,4); // 相对日期：避免硬编码日期随天推进误判过期
    I.stale     = ivState({status:'upcoming',date:past}, td);    // 过期未处理 → overdue
    I.today     = ivState({status:'upcoming',date:td}, td);      // 今天 → today
    I.future    = ivState({status:'upcoming',date:future}, td);  // 未来 → upcoming
    I.done      = ivState({status:'done',date:past}, td);        // 终态优先 → done
    I.cancelled = ivState({status:'cancelled',date:future}, td); // 终态优先 → cancelled
    I.noDate    = ivState({status:'upcoming',date:''}, td);      // 空日期 → upcoming
    // 徽章文案三态
    I.badgeOverdue=ivStatusBadge({status:'upcoming',date:past});
    I.badgeToday=ivStatusBadge({status:'upcoming',date:td});
    I.badgeFuture=ivStatusBadge({status:'upcoming',date:future});
    // 卡片渲染：过期卡含“标记完成”按钮、含 overdue 类、不含“取消”按钮；未来卡含“取消”
    const staleIv={id:'ivX',status:'upcoming',date:past,company:'字节',name:'x'};
    const futureIv={id:'ivY',status:'upcoming',date:future,company:'腾讯'};
    I.cardStale   = interviewCardHtml(staleIv, td);
    I.cardFuture  = interviewCardHtml(futureIv, td);
    I.className   = ivCardClass(staleIv);
    // 过期记录点标记完成 → status 落 done
    state=defaultState();
    state.interviews=[{id:'ivZ',status:'upcoming',date:'2026-12-10',company:'A',ts:1}];
    ivMarkDone('ivZ');
    I.marked=state.interviews[0].status==='done' && state.interviews[0].ts>1;
  }catch(e){ I.err=e.name+': '+e.message; }
  globalThis.__IV=I;
})(); }catch(e){ globalThis.__IVERR=e.name+': '+e.message; }
`;
  // ===== 生病记录模块行为级（v2026-12-16a）=====
  const sickScript = `
;globalThis.__SKERR=null;
;try{ (function(){
  const K={};
  try{
    state=defaultState();
    K.defaultEmpty=Array.isArray(state.sickRecords)&&state.sickRecords.length===0;
    K.levels=SICK_LEVELS.join(',');
    // 持续天数（含首尾）
    K.days=sickDays({ds:'2026-12-10',end:'2026-12-13'});         // 4
    K.daysOne=sickDays({ds:'2026-12-10',end:'2026-12-10'});      // 1
    K.daysOngoing=sickDays({ds:'2026-12-10',end:''});            // 0（进行中）
    K.daysBad=sickDays({ds:'2026-12-13',end:'2026-12-10'});      // 0（倒置防呆）
    // 统计：总量/本月/未痊愈/平均天数
    const ym=currentMonthKey(), td=today();
    state.sickRecords=[
      {id:'a',ds:td,name:'感冒',level:'中',end:'',ts:3},
      {id:'b',ds:td,name:'发烧',level:'重',meds:'布洛芬',end:td,ts:2},
      {id:'c',ds:'2020-01-01',name:'旧病',level:'轻',end:'2020-01-02',ts:1}
    ];
    K.stats=sickStats();
    K.sorted=sickSorted().map(r=>r.id).join(','); // 同日按 ts 倒序 → a,b,c
    // 渲染含关键文案与转义
    K.emptyRender=(function(){ state.sickRecords=[]; var el=document.createElement('div'); var og=document.getElementById; document.getElementById=function(id){return id==='main'?el:og(id);}; renderSick(); document.getElementById=og; return el.innerHTML.indexOf('希望这一页一直空着')>=0; })();
    K.xss=(function(){ var el=document.createElement('div'); var h=sickCardHtml({id:'x',ds:td,name:'<img src=x onerror=1>',level:'轻',end:td,note:'<b>x</b>'}); return h.indexOf('&lt;img')>=0 && h.indexOf('<img src=x')<0 && h.indexOf('&lt;b&gt;')>=0; })();
    // mergeState：按 id 并集 + ts LWW
    state=defaultState();
    state.sickRecords=[{id:'m1',ds:'2026-12-01',name:'本地',level:'轻',end:'',ts:100}];
    mergeState({ sickRecords:[
      {id:'m1',ds:'2026-12-01',name:'远端新',level:'中',end:'',ts:200},
      {id:'m2',ds:'2026-12-02',name:'远端独有',level:'轻',end:'',ts:50}
    ]});
    K.mergeIds=state.sickRecords.map(r=>r.id).sort().join(',');
    K.mergeWinner=(state.sickRecords.find(r=>r.id==='m1')||{}).name;
    // saveSick：通过 mock 输入框写入 + 日期校验
    state=defaultState();
    var vals={sickDs:td,sickName:'感冒',sickLevel:'中',sickMeds:'',sickEnd:'',sickNote:''};
    var og2=document.getElementById;
    document.getElementById=function(id){ if(id in vals) return {value:vals[id]}; return og2(id); };
    var origToast=globalThis.toast; globalThis.toast=function(){};
    var origClose=globalThis.closeSheet; globalThis.closeSheet=function(){};
    var origRender=globalThis.renderSick; globalThis.renderSick=function(){};
    saveSick(null);
    K.saved=state.sickRecords.length===1 && state.sickRecords[0].name==='感冒' && !!state.sickRecords[0].id;
    // 未来日期拒绝
    vals.sickDs='2999-01-01';
    saveSick(null);
    K.rejectFuture=state.sickRecords.length===1;
    // 痊愈日早于生病日拒绝
    vals.sickDs=td; vals.sickEnd='2000-01-01';
    saveSick(null);
    K.rejectBadEnd=state.sickRecords.length===1;
    globalThis.toast=origToast; globalThis.closeSheet=origClose; globalThis.renderSick=origRender;
    document.getElementById=og2;
  }catch(e){ K.err=e.name+': '+e.message; }
  globalThis.__SK=K;
})(); }catch(e){ globalThis.__SKERR=e.name+': '+e.message; }
`;
  const aiDatesScript = `
;globalThis.__AIDERR=null;
;try{ (function(){
  const A={};
  const ts=(y,m,d,h)=>new Date(y,m-1,d,h||10).getTime();
  state=defaultState();
  try{
    state.modules.ai={records:{'2026-08-10':{done:true},'2026-08-11':{done:true}}};
    state.modules.news={records:{'2026-12-18':{done:true}}};
    state.aiDaily={'2026-12-20':[100,101],'2026-12-21':[102,103],'2026-12-22':[104,105],'2026-12-23':[106,107,108]};
    state.aiStudyTs={100:ts(2026,12,20),101:ts(2026,12,20),102:ts(2026,12,21),103:ts(2026,12,21),
      106:ts(2026,12,23),107:ts(2026,12,23),108:ts(2026,12,23)};
    A.t1=recentCheckinsHtml('ai');
    A.isDoneMatch=[isDone('ai','2026-12-23'),isDone('ai','2026-12-22')];
    A.other=recentCheckinsHtml('news');
    A.oldKept=Object.keys(state.modules.ai.records).length;
  }catch(e){ A.t1Err=e.name+': '+e.message; }
  try{
    state.aiDaily={}; A.empty=recentCheckinsHtml('ai');
    delete state.aiDaily; A.undef=recentCheckinsHtml('ai');
  }catch(e){ A.emptyErr=e.name+': '+e.message; }
  try{
    state.aiDaily={}; state.aiStudyTs={};
    for(let i=20;i>=1;i--){
      const d=addDays(today(),-i), p=d.split('-');
      state.aiDaily[d]=[i]; state.aiStudyTs[i]=ts(+p[0],+p[1],+p[2]);
    }
    A.many=recentCheckinsHtml('ai'); A.oldest=addDays(today(),-20).slice(5);
  }catch(e){ A.manyErr=e.name+': '+e.message; }
  try{
    state.aiDaily={'2026-12-01':[],'2026-12-02':[999]}; state.aiStudyTs={};
    A.bad=recentCheckinsHtml('ai');
  }catch(e){ A.badErr=e.name+': '+e.message; }
  globalThis.__AID=A;
})(); }catch(e){ globalThis.__AIDERR=e.name+': '+e.message; }
`;
  const aiV2Script = `
;globalThis.__AIV2ERR=null;
;try{ (function(){
  const V={};
  const og=document.getElementById;
  const mk=(id)=>({ id, innerHTML:'', value:'', dataset:{}, textContent:'', style:{}, className:'',
    classList:{add(){},remove(){}}, querySelectorAll:()=>[], appendChild(){}, remove(){},
    setAttribute(){}, getAttribute(){return null;}, addEventListener(){} });
  const nodes={ sheet:mk('sheet'), sheetMask:mk('sheetMask'), main:mk('main') };
  document.getElementById=function(id){ if(!nodes[id]) nodes[id]=mk(id); return nodes[id]; };
  const ts=(d)=>new Date(d+'T10:00:00').getTime();
  const td=today(), yd=addDays(td,-1);
  V.ydMd=yd.slice(5); V.tsTd=ts(td);
  try{
    // T1：最低层仅 1 张，其余在第 1/2 层 → 今日补足 5 张且当天固定
    state=defaultState(); state.aiRoundStudy={}; state.aiQueueTs={};
    const all=aiTermIdxList();
    state.aiRoundStudy[all[0]]=0;
    for(let i=1;i<all.length;i++) state.aiRoundStudy[all[i]]= (i%3===0?2:1);
    V.picks=aiTodayPicks(); V.pickLen=V.picks.length;
    V.pickStable=JSON.stringify(V.picks)===JSON.stringify(aiTodayPicks());
  }catch(e){ V.t1Err=e.name+': '+e.message; }
  try{
    // T2：答错入队排最前，总数仍 5
    state=defaultState(); state.aiRoundStudy={}; state.aiQueueTs={40:Date.now()+100000};
    V.qPicks=aiTodayPicks(); V.qFirst=V.qPicks[0]; V.qLen=V.qPicks.length;
  }catch(e){ V.t2Err=e.name+': '+e.message; }
  try{
    // T3：昨天 5 张全刷完，今天刷其中 1 张 → 昨天完成不被抹除
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    state.aiDaily[yd]=[0,1,2,3,4]; [0,1,2,3,4].forEach(i=> state.aiStudyTs[i]=ts(yd));
    aiSyncDayDone(yd); V.ydBefore=aiDayDone(yd);
    state.aiDaily[td]=[0]; state.aiStudyTs[0]=ts(td); aiSyncDayDone(td);
    V.ydAfter=aiDayDone(yd); V.datesAfter=recentCheckinsHtml('ai');
  }catch(e){ V.t3Err=e.name+': '+e.message; }
  try{
    // T3b：aiStudyTerm 覆盖旧时间戳前的写前封存
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    state.aiStudy={}; state.aiRoundStudy={};
    state.aiDaily[yd]=[0,1]; state.aiStudyTs[0]=ts(yd); state.aiStudyTs[1]=ts(yd);
    aiSyncDayDone(yd); aiStudyTerm(0);
    V.preserveYd=!!(state.aiDailyDone[yd]&&state.aiDailyDone[yd].done);
  }catch(e){ V.t3bErr=e.name+': '+e.message; }
  try{
    // T4：单日补昨天（时间戳被覆盖场景），且不改复习遍数与时间戳
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    state.aiDaily[yd]=[0,1,2,3,4]; [0,1,2,3,4].forEach(i=> state.aiStudyTs[i]=ts(yd));
    state.aiStudyTs[0]=ts(td);
    V.ydRawBefore=aiDayDoneRaw(yd); V.ydDoneBefore=aiDayDone(yd);
    openAiMakeup(); document.getElementById('amDate').value=yd; nodes.sheet.dataset.amPicks='[0,1,2,3,4]'; doAiMakeup();
    V.ydDoneAfter=aiDayDone(yd); V.mkSrc=state.aiDailyDone[yd]&&state.aiDailyDone[yd].src;
    V.studyTsAfter=state.aiStudyTs[0]; V.studyAfter=JSON.stringify(state.aiStudy||{});
  }catch(e){ V.t4Err=e.name+': '+e.message; }
  try{
    // T5：半途完成日补勾当天已刷卡
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    state.aiDaily[yd]=[0,1,2,3,4]; state.aiStudyTs[0]=ts(yd); state.aiStudyTs[1]=ts(yd);
    openAiMakeup(); document.getElementById('amDate').value=yd; doAiMakeup();
    V.halfDone=aiDayDone(yd); V.halfPicks=state.aiDailyDone[yd]&&state.aiDailyDone[yd].picks;
  }catch(e){ V.t5Err=e.name+': '+e.message; }
  try{
    // T6：区间批量补（已完成跳过、空白日按日期种子补记 5 张）
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    const d0=addDays(yd,-2), d1=yd;
    state.aiDaily[d0]=[0]; state.aiStudyTs[0]=ts(d0); aiSyncDayDone(d0);
    openAiMakeup();
    document.getElementById('amStart').value=d0;
    document.getElementById('amEnd').value=d1;
    doBatchAiMakeup();
    V.batchDone0=aiDayDone(d0); V.batchDone1=aiDayDone(d1);
    V.batchSrc0=state.aiDailyDone[d0]&&state.aiDailyDone[d0].src;
    V.batchPicks1=(state.aiDaily[d1]||[]).length;
  }catch(e){ V.t6Err=e.name+': '+e.message; }
  try{
    // T7：撤销不影响任何历史日
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    state.aiDaily[yd]=[0]; state.aiStudyTs[0]=ts(yd); aiSyncDayDone(yd);
    state.aiDaily[td]=[1]; state.aiStudyTs[1]=ts(td); aiSyncDayDone(td);
    aiStudyUndo(1); V.undoYd=aiDayDone(yd);
  }catch(e){ V.t7Err=e.name+': '+e.message; }
  try{
    // T8：今天 / 未来与起止颠倒均拒绝
    state=defaultState(); state.aiDaily={}; state.aiStudyTs={}; state.aiDailyDone={};
    openAiMakeup();
    document.getElementById('amDate').value=td; doAiMakeup();
    document.getElementById('amStart').value=yd; document.getElementById('amEnd').value=td; doBatchAiMakeup();
    V.rejectToday=Object.keys(state.aiDailyDone||{}).length===0;
  }catch(e){ V.t8Err=e.name+': '+e.message; }
  try{
    // T9：aiDailyDone 同步合并按 ts last-write-wins
    state=defaultState(); state.aiDailyDone={};
    mergeState({aiDailyDone:{[yd]:{done:true,ts:2000,src:'makeup'}}});
    V.mergeIn=!!(state.aiDailyDone[yd]&&state.aiDailyDone[yd].done);
    state.aiDailyDone[yd]={done:false,ts:1000,src:'checkin'};
    mergeState({aiDailyDone:{[yd]:{done:true,ts:3000,src:'makeup'}}});
    V.mergeLww=state.aiDailyDone[yd].ts===3000 && state.aiDailyDone[yd].done===true;
  }catch(e){ V.t9Err=e.name+': '+e.message; }
  document.getElementById=og;
  globalThis.__AIV2=V;
})(); }catch(e){ globalThis.__AIV2ERR=e.name+': '+e.message; }
`;
  // ===== 运动打卡（v2026-12-26a）：居家锻炼统计 + 补卡 + 与历史训练打卡合并口径 =====
  const exCheckinScript = `
;globalThis.__EXERR=null;
;try{ (function(){
  const R={};
  state=defaultState();
  const td=today(), yd=addDays(td,-1), fut=addDays(td,1);
  const blank=()=>({done:false,trainDone:false,weight:null,bodyFat:null,bmi:null,bmr:null,exercises:[],meals:{breakfast:[],lunch:[],snack:[],dinner:[]},note:''});
  // 1) 今日打卡 / 撤销：写 trainDone 与 ts，不动 dietMode / 运动 / 饮食
  state.modules.mana.records[td]=Object.assign(blank(),{dietMode:'rest'});
  const before=JSON.stringify(state.modules.mana.records[td].meals);
  toggleTrainDone();
  R.on=trainDoneOf(rec('mana')[td]);
  R.ts=typeof rec('mana')[td].ts==='number';
  R.keepDiet=state.modules.mana.records[td].dietMode==='rest';
  R.keepMeals=JSON.stringify(state.modules.mana.records[td].meals)===before;
  toggleTrainDone();
  R.off=rec('mana')[td].trainDone===false;
  // 2) 指定日期补记 / 撤销 + 未来日期拒绝
  R.setYd=setTrainDoneOn(yd,true)===true && trainDoneOf(rec('mana')[yd]);
  R.futureReject=setTrainDoneOn(fut,true)===false && !rec('mana')[fut];
  R.unsetYd=setTrainDoneOn(yd,false)===true && rec('mana')[yd].trainDone===false;
  // 3) 批量补：只补未打卡、拒绝未来 / 颠倒 / 缺日期 / 全已打
  const a=addDays(yd,-1), b=yd;
  state.modules.mana.records[b]=Object.assign(blank(),{trainDone:true});
  R.batchN=batchExDone(a,b);
  R.batchA=trainDoneOf(rec('mana')[a]);
  R.batchBkeep=trainDoneOf(rec('mana')[b]);
  R.batchFuture=batchExDone(a,td)===0;
  R.batchAllDone=batchExDone(a,b)===0;
  R.batchReverse=batchExDone(b,a)===0;
  R.batchNoDate=batchExDone('','')===0;
  // 4) 周视图合并口径 + 老记录无字段按未打卡
  R.weekOn=weekGridHtml(ds=>{ const r=rec('mana')[ds]; if(r&&r.trainDone) return 'on'; if(r&&r.trainSkip) return 'skip'; return false; },4).includes('on');
  R.legacy=trainDoneOf({done:true,weight:60})===false;
  // 5) CSV：列名与「仅打卡无明细」导出
  const csvOut=[]; const _show=showCSVModal;
  showCSVModal=(name,txt)=>{ csvOut.push(txt); };
  exportModuleCSV('mana-train');
  showCSVModal=_show;
  const lines=(csvOut[0]||'').split('\\r\\n');
  R.csvHeader=lines[0]||'';
  R.csvHasA=lines.some(l=>l.startsWith(a+','));
  R.csvHasOn=R.csvHeader.includes('有运动/训练打卡');
  // 6) mergeState 按 ts LWW 同步打卡
  state=defaultState();
  const y3=addDays(today(),-3);
  state.modules.mana.records[y3]=Object.assign(blank(),{ts:100});
  mergeState({modules:{mana:{records:{[y3]:Object.assign(blank(),{trainDone:true,ts:200})}}}});
  R.merge=trainDoneOf(state.modules.mana.records[y3]);
  globalThis.__EX=R;
})(); }catch(e){ globalThis.__EXERR=e.name+': '+e.message; }
`;
  // ===== R1-R6 行为级（v2026-12-30a）：月报扩展 / 体重月报 / 睡眠录入 / 中文数字菜名 =====
  const t35Script = `
;globalThis.__T35ERR=null;
;try{ (function(){
  const T={};
  try{
    state=defaultState();
    state.settings.goal.weight=59.5;
    const ym=today().slice(0,7);
    const ds=n=>ym+'-'+String(n).padStart(2,'0');
    Object.keys(state.modules.mana.records).forEach(k=>{ if(k.slice(0,7)===ym) delete state.modules.mana.records[k]; });
    const r1=manaDay(ds(1)); r1.weight=61.0; r1.sleepMin=420; r1.sleepTime='01:30';
    const r2=manaDay(ds(2)); r2.weight=60.2; r2.trainDone=true; r2.freeMeal=true;
    r2.meals.lunch=[{n:'五花肉炒包菜',k:300}]; r2.sleepMin=480; r2.sleepTime='23:30';
    const r3=manaDay(ds(3)); r3.weight=60.6; r3.trainDone=true;
    r3.meals.lunch=[{n:'套餐',k:3000}]; r3.sleepDur=6.5; r3.sleepTime='02:10';
    const r4=manaDay(ds(4)); r4.meals.lunch=[{n:'大餐',k:3200}]; r4.sleepTime='00:59'; r4.sleepDur=25;
    T.ex=calcMonthlyExtra(ym);
    T.wSeries=weightMonthSeries(ym);
    const el=document.createElement('div');
    const og=document.getElementById;
    document.getElementById=function(id){ return id==='main'?el:og(id); };
    try{ renderMonthly(); T.monthly=el.innerHTML; }finally{ document.getElementById=og; }
    // saveBody 睡眠字段往返与非法值清空
    const nodes={};
    document.getElementById=function(id){ if(!nodes[id]) nodes[id]={value:''}; return nodes[id]; };
    try{
      nodes.weightInput={value:'60.1'}; nodes.bodyFatInput={value:''};
      nodes.bmiInput={value:''}; nodes.bmrInput={value:''};
      nodes.sleepHourInput={value:'6'}; nodes.sleepMinInput={value:'57'}; nodes.sleepTimeInput={value:'01:20'};
      const osave=save, orenderMana=renderMana, otoast=toast;
      save=function(){}; renderMana=function(){}; toast=function(){};
      try{ saveBody(); }finally{ save=osave; renderMana=orenderMana; toast=otoast; }
      const t=manaToday(); T.savedSleepMin=t.sleepMin; T.savedSleepDur=t.sleepDur; T.savedSleepTime=t.sleepTime; T.savedDone=t.done;
      nodes.sleepHourInput={value:'25'}; nodes.sleepMinInput={value:'60'}; nodes.sleepTimeInput={value:'99:99'};
      save=function(){}; renderMana=function(){}; toast=function(){};
      try{ saveBody(); }finally{ save=osave; renderMana=orenderMana; toast=otoast; }
      T.clearedSleepMin=t.sleepMin; T.clearedSleepDur=t.sleepDur; T.clearedSleepTime=t.sleepTime;
    }finally{ document.getElementById=og; }
    // R6：中文数字菜名不得被当份数
    state.customFoods=[{n:'五花肉炒包菜',k:300,u:''}];
    T.pork=matchFood('五花肉炒包菜');
    T.pork2=matchFood('五花肉炒包菜 2 份');
    T.salmon=matchFood('三文鱼');
    T.eggs=matchFood('2个鸡蛋');
  }catch(e){ T.err=e.name+': '+e.message; }
  globalThis.__T35=T;
})(); }catch(e){ globalThis.__T35ERR=e.name+': '+e.message; }
`;
  // ===== R7 行为级（v2026-12-30b）：月报各书目隐藏所选月份之前已读完的书 =====
  const t37Script = `
;globalThis.__T37ERR=null;
;try{ (function(){
  const R={};
  try{
    state=defaultState();
    state.readingBooks=[
      {name:'深奥的简洁',total:300,current:300,finished:true,finishedDate:'2026-10-30'},
      {name:'生活的代价',total:260,current:260,finished:true,finishedDate:'2026-11-27'},
      {name:'爱弥儿',total:400,current:220,finished:false,finishedDate:''},
      {name:'本月读完',total:100,current:100,finished:true,finishedDate:'2026-12-10'}
    ];
    state.readingFinished=[
      {name:'深奥的简洁',finishedDate:'2026-10-30',total:300},
      {name:'生活的代价',finishedDate:'2026-11-27',total:260},
      {name:'本月读完',finishedDate:'2026-12-10',total:100}
    ];
    state.readPages={
      '2026-12':{bookStart:{'深奥的简洁':300,'生活的代价':260,'爱弥儿':200,'本月读完':80},bookEnd:{'深奥的简洁':300,'生活的代价':260,'爱弥儿':220,'本月读完':100}},
      '2026-11':{bookStart:{'深奥的简洁':290,'生活的代价':250},bookEnd:{'深奥的简洁':300,'生活的代价':260,'爱弥儿':200}}
    };
    R.pagesDec=computeMonthPages('2026-12').pages;
    const el=document.createElement('div'), msel={value:'2026-12'};
    const og=document.getElementById;
    document.getElementById=function(id){ return id==='main'?el:(id==='msel'?msel:og(id)); };
    try{
      renderMonthly(); R.dec=el.innerHTML;
      msel.value='2026-11'; renderMonthly(); R.nov=el.innerHTML;
      state.readingFinished.push({name:'无日期书',finishedDate:''});
      R.noDate=booksFinishedBeforeMonth('2026-12').has('无日期书');
      state.readingFinished.push({name:'爱弥儿',finishedDate:'2026-10-01',total:400});
      state.readingBooks[2].finished=true; state.readingBooks[2].finishedDate='2026-10-01';
      state.readingFinished.push({name:'本月读完',finishedDate:'2026-11-30',total:100});
      state.readingBooks[3].finished=true; state.readingBooks[3].finishedDate='2026-11-30';
      msel.value='2026-12'; renderMonthly(); R.allHidden=el.innerHTML;
      state.readingFinished=null; state.readingBooks=null;
      R.errSafe=booksFinishedBeforeMonth('2026-12').size;
      renderMonthly(); R.errRender=el.innerHTML.length;
    }finally{ document.getElementById=og; }
  }catch(e){ R.err=e.name+': '+e.message; }
  globalThis.__T37=R;
})(); }catch(e){ globalThis.__T37ERR=e.name+': '+e.message; }
`;
  // ===== O1/O2/O3 行为级（v2026-12-30c）：每日打卡完读判定 + 单弹窗 + 月报汇总同口径 =====
  const t38Script = `
;globalThis.__T38ERR=null;
;try{ (function(){
  const R={};
  try{
    state=defaultState();
    state.readingBooks=[
      {name:'打卡读完书',total:100,current:80,finished:false,finishedDate:''},
      {name:'在读书',total:300,current:120,finished:false,finishedDate:''}
    ];
    state.readingFinished=[]; state.readPages={}; state.readDaily={};
    const nodes={};
    document.getElementById=function(id){ if(!nodes[id]) nodes[id]={value:''}; return nodes[id]; };
    const osave=save, oclose=closeSheet, otoast=toast, oceleb=readingCelebrate, ofinish=readingFinishCelebrate, orender=render;
    let celebCalls=0, finishCalls=0, lastFins=null;
    save=function(){}; closeSheet=function(){}; toast=function(){}; render=function(){};
    readingCelebrate=function(mins,ach,fins){ celebCalls++; lastFins=fins; };
    readingFinishCelebrate=function(){ finishCalls++; };
    try{
      nodes.rdp0={value:'100'}; nodes.rdp1={value:'130'};
      submitPageProgress();
      R.b0=Object.assign({},state.readingBooks[0]);
      R.shelf=(state.readingFinished||[]).map(x=>x.name);
      R.celebCalls=celebCalls; R.finishCalls=finishCalls; R.lastFins=lastFins;
      nodes.rdp0={value:'100'}; nodes.rdp1={value:'130'};
      submitPageProgress();
      R.againCalls=celebCalls; R.againFinishCalls=finishCalls; R.againDate=state.readingBooks[0].finishedDate;
      nodes.rdp0={value:'80'};
      submitPageProgress();
      R.rollbackFinished=state.readingBooks[0].finished;
      R.rollbackShelf=(state.readingFinished||[]).map(x=>x.name);
      state.readingBooks[0].current=80; state.readingBooks[0].finished=false;
      state.readingBooks[0].finishedDate=''; state.readingFinished=[];
      nodes.rdp0={value:'100'}; nodes.rdp1={value:'130'};
      _pendingReadAction=function(){ readingComplete(10); };
      celebCalls=0; finishCalls=0; lastFins=null;
      submitPageProgress();
      R.actionCelebCalls=celebCalls; R.actionFinishCalls=finishCalls; R.actionFins=lastFins;
      R.done=rec('reading')[today()].done;
    }finally{
      save=osave; closeSheet=oclose; toast=otoast;
      readingCelebrate=oceleb; readingFinishCelebrate=ofinish; render=orender;
      _pendingReadAction=null; _pendingFinishBooks=[];
    }
    state=defaultState();
    state.readingBooks=[
      {name:'深奥的简洁',total:300,current:300,finished:true,finishedDate:'2026-10-30'},
      {name:'生活的代价',total:260,current:260,finished:true,finishedDate:'2026-11-27'},
      {name:'爱弥儿',total:400,current:220,finished:false,finishedDate:''}
    ];
    state.readingFinished=[
      {name:'深奥的简洁',finishedDate:'2026-10-30',total:300},
      {name:'生活的代价',finishedDate:'2026-11-27',total:260}
    ];
    state.readPages={'2026-12':{bookStart:{'爱弥儿':200},bookEnd:{'爱弥儿':220,'深奥的简洁':300,'生活的代价':260}}};
    state.readDaily={};
    const mp=computeMonthPages('2026-12');
    R.o3={startV:mp.startV,endV:mp.endV,pages:mp.pages,startKeys:Object.keys(mp.start),endKeys:Object.keys(mp.end)};
  }catch(e){ R.err=e.name+': '+e.message; }
  globalThis.__T38=R;
})(); }catch(e){ globalThis.__T38ERR=e.name+': '+e.message; }
`;
  // ===== O4 行为级（v2026-12-30d）：体重页睡眠时长周视图 =====
  const t39Script = `
;globalThis.__T39ERR=null;
;try{ (function(){
  const R={};
  try{
    state=defaultState();
    const td=new Date(), dow=(td.getDay()+6)%7;
    const curStart=new Date(td); curStart.setDate(td.getDate()-dow);
    const dayOf=(w,i)=>{ const d=new Date(curStart); d.setDate(curStart.getDate()-w*7+i); return fmt(d); };
    const set=(ds,v)=>{ manaDay(ds).sleepMin=v; };
    set(dayOf(0,0),330); set(dayOf(0,1),390); set(dayOf(0,2),450); set(dayOf(0,3),480);
    set(dayOf(1,0),570); manaDay(dayOf(1,1)).sleepDur=7.0; // 旧小时字段兼容
    set(dayOf(2,0),1500); set(dayOf(2,1),0); set(dayOf(2,2),NaN);
    R.html=sleepWeeksHtml(4);
    const el=document.createElement('div');
    const og=document.getElementById;
    document.getElementById=function(id){ return id==='main'?el:og(id); };
    try{ renderMana(); R.mana=el.innerHTML; }finally{ document.getElementById=og; }
    state=defaultState();
    R.empty=sleepWeeksHtml(4);
  }catch(e){ R.err=e.name+': '+e.message; }
  globalThis.__T39=R;
})(); }catch(e){ globalThis.__T39ERR=e.name+': '+e.message; }
`;
  // ===== O5 行为级（v2026-12-30e）：睡眠时长时分输入与分钟口径 =====
  const t40Script = `
;globalThis.__T40ERR=null;
;try{ (function(){
  const R={};
  try{
    state=defaultState();
    R.fmt417=fmtSleep(417); R.fmt420=fmtSleep(420); R.fmtNull=fmtSleep(null);
    R.compat=sleepMinOf({sleepDur:6.95}); R.badMin=sleepMinOf({sleepMin:1500});
    const r=manaDay(today()); r.weight=60.0; r.sleepMin=417; r.sleepTime='01:20';
    R.hist=manaHistoryHtml();
    const el=document.createElement('div');
    const og=document.getElementById;
    document.getElementById=function(id){ return id==='main'?el:og(id); };
    try{ renderMana(); R.mana=el.innerHTML; }finally{ document.getElementById=og; }
    R.week=sleepWeeksHtml(4);
    let csv='';
    const oshow=showCSVModal;
    showCSVModal=function(fn,txt){ csv=txt; };
    try{ exportModuleCSV('mana-weight'); }finally{ showCSVModal=oshow; }
    R.csv=csv;
    const nodes={};
    document.getElementById=function(id){ if(!nodes[id]) nodes[id]={value:''}; return nodes[id]; };
    const osave=save, orenderMana=renderMana, otoast=toast;
    save=function(){}; renderMana=function(){}; toast=function(){};
    try{
      nodes.weightInput={value:''}; nodes.bodyFatInput={value:''}; nodes.bmiInput={value:''}; nodes.bmrInput={value:''};
      nodes.sleepHourInput={value:'24'}; nodes.sleepMinInput={value:'0'}; nodes.sleepTimeInput={value:''};
      saveBody(); R.m1440=manaToday().sleepMin;
      nodes.sleepHourInput={value:''}; nodes.sleepMinInput={value:'57'};
      saveBody(); R.mOnly57=manaToday().sleepMin;
      nodes.sleepHourInput={value:'7'}; nodes.sleepMinInput={value:''};
      saveBody(); R.mOnly7=manaToday().sleepMin;
    }finally{ document.getElementById=og; save=osave; renderMana=orenderMana; toast=otoast; }
  }catch(e){ R.err=e.name+': '+e.message; }
  globalThis.__T40=R;
})(); }catch(e){ globalThis.__T40ERR=e.name+': '+e.message; }
`;
  try{
    vm.runInContext(appJs + tail + p0Script + v7Script + homeScript + p2Script + p1Script + credsScript + p3Script + foodScript + migrateScript + strengthScript + dinnerScript + v2Script + trainScript + interviewScript + sickScript + aiDatesScript + aiV2Script + exCheckinScript + t35Script + t37Script + t38Script + t39Script + t40Script, ctx, {filename:'index.html', timeout:15000});
    if(ctx.__E) bad('AI 视图 aiLearn() 运行时异常', ctx.__E);
    else if(typeof ctx.__R !== 'string' || !ctx.__R.length) bad('AI 视图 aiLearn() 未产出 HTML');
    else ok('AI 视图 aiLearn() 运行时无异常（默认态，'+ctx.__R.length+' 字符）');
    if(ctx.__E2) bad('AI 视图 aiLearn() 运行时异常（插队标记态）', ctx.__E2);
    else ok('AI 视图 aiLearn() 运行时无异常（插队标记态）');
  }catch(e){ bad('AI 视图运行时校验未能执行', e.message); }

  // ===== AI 底部打卡日期口径行为级判定（v2026-12-24a）=====
  if(ctx.__AIDERR) bad('AI 打卡日期脚本执行异常', ctx.__AIDERR);
  const A=ctx.__AID||{};
  if(A.t1Err||A.emptyErr||A.manyErr||A.badErr) bad('AI 打卡日期渲染异常', A.t1Err||A.emptyErr||A.manyErr||A.badErr);
  else if(!/12-20/.test(A.t1||'') || !/12-21/.test(A.t1||'') || !/12-23/.test(A.t1||'')
       || /08-10|08-11|12-22/.test(A.t1||'') || !/最近 3 天/.test(A.t1||'') || /今天完成一次/.test(A.t1||'')
       || String(A.isDoneMatch)!=='true,false') bad('AI 底部打卡日期口径未与 isDone 对齐', (A.t1||'').slice(0,200));
  else ok('AI 底部打卡日期走 aiDayDone 口径（仅 12 月完成日，8 月旧记录与未完成日均不显示）');
  if(A.other && /12-18/.test(A.other) && !/08-10/.test(A.other) && A.oldKept===2)
    ok('其他模块打卡日期口径不变，且 rec(ai) 8 月旧数据未被删除');
  else bad('其他模块日期或旧数据保留异常', JSON.stringify({other:A.other,oldKept:A.oldKept}));
  if(A.empty && A.undef && /今天刷完 5 张术语卡/.test(A.empty) && /今天刷完 5 张术语卡/.test(A.undef))
    ok('AI 打卡日期空态（aiDaily 为空 / 缺失）正确且无异常');
  else bad('AI 打卡日期空态异常', JSON.stringify({empty:A.empty,undef:A.undef}));
  if(A.many && /最近 16 天/.test(A.many) && A.oldest && !A.many.includes(A.oldest))
    ok('AI 打卡日期按降序最多显示最近 16 天');
  else bad('AI 打卡日期 16 天上限异常', JSON.stringify({many:(A.many||'').slice(0,160),oldest:A.oldest}));
  if(A.bad && /今天刷完 5 张术语卡/.test(A.bad)) ok('AI 打卡日期异常数据（空批次/缺时间戳）不抛错且不计入');
  else bad('AI 打卡日期异常数据兜底失败', (A.bad||'').slice(0,160));

  // ===== AI 每日 5 张 / 完成快照 / 补打卡行为级判定（v2026-12-24b）=====
  if(ctx.__AIV2ERR) bad('AI v2 脚本执行异常', ctx.__AIV2ERR);
  const AV=ctx.__AIV2||{};
  const vErrs=['t1Err','t2Err','t3Err','t3bErr','t4Err','t5Err','t6Err','t7Err','t8Err','t9Err'].map(k=>AV[k]).filter(Boolean);
  if(vErrs.length) bad('AI v2 内部执行异常', vErrs.join(' | '));
  else{
    if(AV.pickLen===5 && AV.pickStable) ok('T1 AI 今日批次跨层补足恒 5 张且当天固定');
    else bad('T1 AI 今日批次不足或未固定', JSON.stringify({len:AV.pickLen,stable:AV.pickStable}));
    if(AV.qLen===5 && AV.qFirst===40) ok('T2 AI 答错/新词入队排最前且总数 5 张');
    else bad('T2 AI 入队优先异常', JSON.stringify({len:AV.qLen,first:AV.qFirst}));
    if(AV.ydBefore===true && AV.ydAfter===true && String(AV.datesAfter||'').includes(AV.ydMd)) ok('T3 今天刷昨天的卡，昨天完成快照不被回溯抹除');
    else bad('T3 昨天完成被回退', JSON.stringify({before:AV.ydBefore,after:AV.ydAfter,md:AV.ydMd}));
    if(AV.preserveYd===true) ok('T3b aiStudyTerm 覆盖时间戳前自动封存旧日完成事实');
    else bad('T3b 写前封存失效', String(AV.preserveYd));
    if(AV.ydRawBefore===false && AV.ydDoneBefore===false && AV.ydDoneAfter===true && AV.mkSrc==='makeup'
       && AV.studyTsAfter===AV.tsTd && AV.studyAfter==='{}') ok('T4 单日补回昨天恢复完成，且不改复习遍数与卡片时间戳');
    else bad('T4 单日补卡口径异常', JSON.stringify({raw:AV.ydRawBefore,before:AV.ydDoneBefore,after:AV.ydDoneAfter,src:AV.mkSrc,ts:AV.studyTsAfter,tsTd:AV.tsTd,study:AV.studyAfter}));
    if(AV.halfDone===true && JSON.stringify(AV.halfPicks)==='[0,1]') ok('T5 半途完成日补勾当天已刷卡，不追加其它卡');
    else bad('T5 半途完成日补勾异常', JSON.stringify({done:AV.halfDone,picks:AV.halfPicks}));
    if(AV.batchDone0===true && AV.batchDone1===true && AV.batchSrc0==='checkin' && AV.batchPicks1===5) ok('T6 区间批量补跳过已完成日，空白日补记 5 张');
    else bad('T6 区间批量补异常', JSON.stringify({d0:AV.batchDone0,d1:AV.batchDone1,src0:AV.batchSrc0,p1:AV.batchPicks1}));
    if(AV.undoYd===true) ok('T7 撤销操作不影响历史日完成状态');
    else bad('T7 撤销回溯抹除历史日', String(AV.undoYd));
    if(AV.rejectToday===true) ok('T8 今天/未来与起止颠倒补卡请求被拒绝');
    else bad('T8 未来日期补卡未被拦截', String(AV.rejectToday));
    if(AV.mergeIn===true && AV.mergeLww===true) ok('T9 aiDailyDone 跨端同步按 ts last-write-wins 合并');
    else bad('T9 aiDailyDone 合并异常', JSON.stringify({in:AV.mergeIn,lww:AV.mergeLww}));
  }

  // ===== P1 行为级判定 =====
  if(ctx.__P1ERR) bad('P1 脱敏脚本执行异常', ctx.__P1ERR);
  const P1=ctx.__P1||{};
  if(P1.backupErr) bad('P1 正式备份序列化异常', P1.backupErr);
  else if(/P1_PAT_X|P1_PASS_X/.test(P1.backup||'')) bad('P1 正式备份仍含 PAT / 加密口令');
  else if(!/P1_GIST_X/.test(P1.backup||'')) bad('P1 正式备份丢了 Gist ID（导入备份会要求重填）');
  else ok('P1 正式备份剔除 PAT/口令、保留 Gist ID（导入免重填）');
  const secRe=/P1_PAT_X|P1_GIST_X|P1_PASS_X|OLD_PAT_X|OLD_GIST_X|OLD_PASS_X/;
  if(P1.fullErr||P1.snapErr) bad('P1 全量脱敏执行异常', P1.fullErr||P1.snapErr);
  else if(secRe.test(P1.full||'')||secRe.test(P1.snap||'')) bad('P1 落盘副本 / 旧快照导出仍含凭证');
  else if(!/keep-me/.test(P1.snap||'')) bad('P1 脱敏误删业务数据');
  else ok('P1 落盘副本与旧快照导出均零凭证，业务数据保留');

  // ===== P2 行为级判定 =====
  if(ctx.__CERR) bad('P2 凭证迁移脚本执行异常', ctx.__CERR);
  const C=ctx.__C||{};
  const hasSec=s=>/OLD_PAT_123|OLD_GIST_456|OLD_PASS_789/.test(s||'');
  if(C.v1&&C.v1.t==='OLD_PAT_123'&&C.v1.g==='OLD_GIST_456'&&C.v1.p==='OLD_PASS_789'&&C.v1.h===22)
    ok('P2/T1 老设备升级后内存凭证与业务设置原样保留');
  else bad('P2/T1 升级后凭证或设置丢失', JSON.stringify(C.v1));
  if(C.main1&&!hasSec(C.main1)&&C.creds1&&/OLD_PAT_123/.test(C.creds1)&&C.mark1==='1'&&C.biz1)
    ok('P2/T1 主存零凭证、独立键有值、迁移幂等标记写入、业务数据不变');
  else bad('P2/T1 迁移结果不符', JSON.stringify({noSec:C.main1&&!hasSec(C.main1),creds:!!C.creds1,mark:C.mark1,biz:C.biz1}));
  if(C.v2&&C.v2.t==='OLD_PAT_123'&&C.main2===C.main1&&C.mark2==='1')
    ok('P2/T1 第二次打开不重复迁移、凭证仍在');
  else bad('P2/T1 迁移不幂等或二次打开丢凭证', JSON.stringify(C.v2));
  if(C.main3&&!hasSec(C.main3)&&C.creds3&&/OLD_PAT_123/.test(C.creds3)&&C.afterSave)
    ok('P2/T3 save() 后主存仍脱敏、独立键仍有凭证、同步配置可用');
  else bad('P2/T3 save() 破坏凭证', JSON.stringify({noSec:C.main3&&!hasSec(C.main3),creds:!!C.creds3,after:C.afterSave}));
  if(C.cleared&&!/OLD_PAT_123/.test(C.cleared)&&C.v4==='') ok('P2/T4 清空凭证语义与改前一致（清空仍生效）');
  else bad('P2/T4 清空凭证语义被改', JSON.stringify({c:C.cleared,v4:C.v4}));
  if(C.failMain&&hasSec(C.failMain)&&C.failMark!=='1'&&C.failCreds&&/OLD_PAT_123/.test(C.failCreds))
    ok('P2/T8 迁移中途失败：原主存保留、标记未写、独立键已有凭证');
  else bad('P2/T8 迁移失败会破坏凭证', JSON.stringify({main:!!C.failMain,mark:C.failMark,creds:!!C.failCreds}));
  if(C.retryMark==='1'&&C.retryV==='OLD_PAT_123') ok('P2/T8 下次启动自动重试成功，全程不提示重填');
  else bad('P2/T8 重试失败', JSON.stringify({mark:C.retryMark,v:C.retryV}));
  if(C.brokenV&&C.brokenV.t==='OLD_PAT_123'&&C.brokenV.g==='OLD_GIST_456'&&C.brokenV.p==='OLD_PASS_789')
    ok('P2/T8 主存损坏时凭证仍从独立键恢复（不需重填）');
  else bad('P2/T8 主存损坏连带丢凭证', JSON.stringify(C.brokenV));

  // ===== P4 行为级判定：写空保护（不再「每次重开都要重填」的根因止血） =====
  if(C.guard&&/KEEP_PAT/.test(C.guard)&&C.guardBack==='KEEP_PAT')
    ok('P4/T9 写空保护：三项清空不抹掉已有凭证，且回灌内存立即可用');
  else bad('P4/T9 写空保护失效', JSON.stringify({guard:C.guard,back:C.guardBack}));
  if(C.guardMain&&!/KEEP_PAT|KEEP_GIST|KEEP_PASS/.test(C.guardMain))
    ok('P4/T9 回灌后主存仍脱敏（凭证未写回 qi_workbench_v2）');
  else bad('P4/T9 凭证被写回主存，安全基线破坏');

  // ===== P0 静态锁（凭证外送 + 关键函数/字段存在性）=====
  const rawFn = htmlJs.match(/async function gistRawWithRetry\([\s\S]*?\n\}/);
  if(rawFn && !/headers\s*:\s*\{[^}]*Authorization/.test(rawFn[0])) ok('Q4 raw 域请求不再外送 PAT');
  else bad('Q4 gistRawWithRetry 仍携带 Authorization（凭证外送）');
  for(const [t,d] of [['recordReadProgress','阅读逐日单一数据源写入'],['computeMonthPages','月报统一页数口径'],
    ['requirePageProgress','打卡进度门禁'],['MERGE_EXPLICIT','mergeState 未登记字段兜底'],
    ['阅读后页','CSV 阅读后页码'],['已打卡项目','CSV 雅思中文项目名'],['新掌握明细','CSV AI 掌握明细']]){
    if(htmlJs.includes(t)) ok('存在：'+d); else bad('缺失：'+d);
  }

  // ===== P0 行为级判定 =====
  if(ctx.__P0ERR) bad('P0 行为校验脚本异常', ctx.__P0ERR);
  const R=ctx.__P0||{};
  if(R.backupErr) bad('备份序列化异常', R.backupErr);
  else if(/SECRET_PAT_X|SECRET_PASS_X/.test(R.backup||'')) bad('备份仍含明文密钥');
  else ok('serializeBackup 脱敏（备份不含 PAT / 加密口令）');
  if(R.mergeErr) bad('mergeState 执行异常', R.mergeErr);
  else{
    if(R.mergeRound===3) ok('mergeState 保留 aiReviewRound（新字段不再静默丢）'); else bad('mergeState 丢失 aiReviewRound', String(R.mergeRound));
    if(R.mergeQuiz&&R.mergeDaily&&R.mergeRead) ok('mergeState 保留自测记录/当日批次/逐日阅读进度');
    else bad('mergeState 丢失新增字段', JSON.stringify({quiz:R.mergeQuiz,daily:R.mergeDaily,read:R.mergeRead}));
    if(R.mergePages&&R.mergePages.A===12) ok('mergeState 保留 readPages 月末快照'); else bad('mergeState 丢失 readPages', JSON.stringify(R.mergePages));
  }
  if(R.pagesErr) bad('computeMonthPages 执行异常', R.pagesErr);
  else{
    if(R.pages===30) ok('本月阅读页数 = 月末30 − 月初0 = 30'); else bad('阅读页数口径错误', String(R.pages));
    if(R.pagesAfterRegression===30) ok('进度回退不抹历史增量（单调最大）'); else bad('进度回退抹掉历史增量', String(R.pagesAfterRegression));
    if(typeof R.negative==='number' && R.negative<0) ok('页数负差不再被夹成 0（走数据异常提示）'); else bad('负差仍被夹 0', String(R.negative));
  }
  if(R.csvIeltsErr) bad('雅思 CSV 执行异常', R.csvIeltsErr);
  else if(/听力·精听/.test(R.csvIelts||'') && /已打卡项目/.test(R.csvIelts||'')) ok('雅思 CSV 导出中文项目名（含已打卡项）');
  else bad('雅思 CSV 仍是数字 id 或缺少项目名', (R.csvIelts||'').slice(0,120));
  if(R.csvAiErr) bad('AI CSV 执行异常', R.csvAiErr);
  else if(/人工智能/.test(R.csvAi||'') && /新掌握明细/.test(R.csvAi||'') && !/undefined/.test(R.csvAi||'')) ok('AI CSV 含术语名/释义/新掌握明细');
  else bad('AI CSV 术语名为空或状态错误', (R.csvAi||'').slice(0,160));
  if(R.csvReadingErr) bad('阅读 CSV 执行异常', R.csvReadingErr);
  else if(/阅读后页/.test(R.csvReading||'') && /,30,/.test(R.csvReading||'')) ok('阅读 CSV 含「阅读后页」数值');
  else bad('阅读 CSV 缺阅读后页码', (R.csvReading||'').slice(0,160));
  if(R.csvFreeMealErr) bad('放纵额度 CSV 执行异常', R.csvFreeMealErr);
  else if(/ISO周/.test(R.csvFreeMeal||'') && /2026-12-20/.test(R.csvFreeMeal||'') && !/火锅/.test(R.csvFreeMeal||'')
       && /聚餐/.test(R.csvFreeMeal||'') && /没吃上正经饭/.test(R.csvFreeMeal||'') && !/2026-12-19/.test(R.csvFreeMeal||''))
    ok('放纵额度 CSV 含放纵日/原因/ISO周，无关记录不导出');
  else bad('放纵额度 CSV 列值或行过滤错误', (R.csvFreeMeal||'').slice(0,200));
  if(R.aiDoneErr) bad('aiDayDone 执行异常', R.aiDoneErr);
  else if(R.aiDone===false) ok('全掌握后 AI 待办仍未完成（复习闭环生效，掌握不短路）');
  else bad('全掌握后 AI 待办被短路为已完成', String(R.aiDone));
  if(R.renderReadingErr) bad('renderReading 运行时异常', R.renderReadingErr);
  else ok('renderReading 运行时无异常（阅读视图）');
  if(R.renderMonthlyErr) bad('renderMonthly 运行时异常', R.renderMonthlyErr);
  else ok('renderMonthly 运行时无异常（月报视图）');
  if(R.baselineErr) bad('ensurePageBaseline 运行时异常', R.baselineErr);
  else ok('ensurePageBaseline 运行时无异常（基准派生）');
  if(R.fallbackErr) bad('模块渲染兜底自检异常', R.fallbackErr);
  else if(R.fallbackThrew) bad('renderModule 未吞掉渲染异常', R.fallbackThrew);
  else if(/这个模块暂时打不开/.test(R.fallbackHtml||'')) ok('模块渲染抛错时显示兜底卡片（不再白屏）');
  else bad('模块渲染异常未渲染兜底卡片', (R.fallbackHtml||'').slice(0,120));

  // ===== V7/V8 行为级判定 =====
  if(ctx.__V7ERR) bad('V7 行为校验脚本异常', ctx.__V7ERR);
  const V=ctx.__V7||{};
  if(V.t43Err) bad('T43 轮次模型执行异常', V.t43Err);
  else{
    if(V.full && Array.isArray(V.counts) && V.counts.every(x=>x===3)) ok('T43 一轮每卡正好刷满 3 遍（12 词 / '+V.days+' 天）');
    else bad('T43 一轮遍数不达标', JSON.stringify(V.counts));
    if(V.dup===0) ok('T43 每日抽卡零重复'); else bad('T43 抽卡出现重复', String(V.dup));
    if(V.advance===1) ok('T43 一轮完成后触发轮次推进'); else bad('T43 轮次推进未触发', String(V.advance));
    if(V.extraCount===3) ok('T44 已刷满 3 遍后再刷仍封顶 3'); else bad('T44 本轮遍数未封顶', String(V.extraCount));
    if(V.roundAfter===1 && Array.isArray(V.countsAfter) && V.countsAfter.every(x=>x===0) && V.masteredKept) ok('T45 轮次推进后遍数清零、掌握状态不清空');
    else bad('T45 轮次推进异常', JSON.stringify({r:V.roundAfter,c:V.countsAfter,m:V.masteredKept}));
  }
  if(V.t46Err) bad('T46 撤销执行异常', V.t46Err);
  else if(V.undoCount===2 && V.undoStudy===2) ok('T46 撤销回 2 遍、累计遍数同步 -1');
  else bad('T46 撤销口径错误', JSON.stringify({c:V.undoCount,s:V.undoStudy}));
  if(V.t47Err) bad('T47 插队执行异常', V.t47Err);
  else if(V.priorBoth && V.priorFront && V.out) ok('T47 答错/新词次日排最前，刷一次即出队');
  else bad('T47 插队或出队失效', JSON.stringify({b:V.priorBoth,f:V.priorFront,o:V.out}));
  if(V.t48Err) bad('T48 合并执行异常', V.t48Err);
  else if(V.antiPending && V.mRound===2) ok('T48 跨端合并不复活答错标记、遍数取较大值');
  else bad('T48 合并口径错误', JSON.stringify({p:V.antiPending,r:V.mRound}));
  if(V.t28Err) bad('T28 周测答错入口执行异常', V.t28Err);
  else if(V.q28Wrong && V.q28Queue && V.q28Mastered && V.q28Ts && V.q28Next) ok('T28 周测答错：不动掌握/不写复习时间，次日排最前');
  else bad('T28 周测答错口径错误', JSON.stringify({w:V.q28Wrong,q:V.q28Queue,m:V.q28Mastered,t:V.q28Ts,n:V.q28Next}));
  if(V.cfgErr) bad('FR-1 配置合并执行异常', V.cfgErr);
  else if(V.cfgId==='GID123' && V.cfgGoal===9 && V.cfgHour===7 && V.cfgToken==='TK' && V.cfgPass==='PW' && V.cfgAct===1.65) ok('FR-1 pull 后本机 settings 不被覆盖（Gist ID 免重填）');
  else bad('FR-1 配置仍被覆盖', JSON.stringify({id:V.cfgId,g:V.cfgGoal,h:V.cfgHour,t:V.cfgToken,p:V.cfgPass,a:V.cfgAct}));
  // ===== V8：进度卡精简 + 轮次基线 =====
  if(V.t60Err) bad('T60-T62 基线执行异常', V.t60Err);
  else{
    if(V.b60First===true && V.b60Round===1 && V.b60Mark===1) ok('T60 老用户基线：历史刷满 3 遍算完成 1 轮');
    else bad('T60 老用户基线错误', JSON.stringify({f:V.b60First,r:V.b60Round,m:V.b60Mark}));
    if(V.b61Again===false && V.b61Round===1) ok('T61 基线幂等：重复调用不重复 +1');
    else bad('T61 基线不幂等', JSON.stringify({a:V.b61Again,r:V.b61Round}));
    if(V.b62First===true && V.b62Round===0 && V.b62Mark===1) ok('T62 新设备基线：不加轮、标记置 1');
    else bad('T62 新设备基线错误', JSON.stringify({f:V.b62First,r:V.b62Round,m:V.b62Mark}));
  }
  if(V.t51Err) bad('T51 进度卡渲染异常', V.t51Err);
  else if(/第 2 轮 · 本轮已完成 2\/\d+ 词/.test(V.titleHtml||'') && /累计完成 <b>1<\/b> 轮/.test(V.titleHtml||'')) ok('T51 标题与累计轮数随本轮进度变化');
  else bad('T51 标题/轮数文案错误', (V.titleHtml||'').slice(0,180));
  if(V.t63Err) bad('T63 跨端合并基线执行异常', V.t63Err);
  else if(V.mBaseRound===1 && V.mBaseMark===1) ok('T63 跨端合并基线取 max，旧端不复活重复 +1');
  else bad('T63 跨端合并基线错误', JSON.stringify({r:V.mBaseRound,m:V.mBaseMark}));
  const aiHtml=ctx.__R||'';
  if(/第 \d+ 轮 · 本轮已完成 \d+\/\d+ 词/.test(aiHtml) && /🏁 累计完成/.test(aiHtml) && /答错排进优先复习，次日出现在今日卡片/.test(aiHtml)) ok('T50 AI 页含新轮次/词数/周测文案，渲染无异常');
  else bad('T50 AI 页新文案缺失', aiHtml.slice(0,160));
  const stale=['总刷卡遍数','累计达成','首轮已学完','下面按层级','刷满 3 遍的词','答错会自动把该术语标记为未掌握'].filter(t=>aiHtml.includes(t));
  if(!stale.length) ok('T64/T67 AI 页旧统计文案零残留');
  else bad('T64 AI 页仍有旧文案', stale.join(','));
  if(V.t65Err) bad('T65 真实 load 基线执行异常', V.t65Err);
  else if(V.ld1===1 && V.ldMark1===1 && V.ldPersist===1 && V.ld2===1) ok('T65 load() 基线立即落盘，重复启动不重复 +1');
  else bad('T65 基线落盘/幂等错误', JSON.stringify({a:V.ld1,m:V.ldMark1,p:V.ldPersist,b:V.ld2}));

  // ===== V9：首页精简（数据速览 / 历史回顾移除）行为级判定 =====
  if(ctx.__HOMEERR) bad('V9 首页行为校验脚本异常', ctx.__HOMEERR);
  const H=ctx.__HOME||{};
  if(H.emptyErr) bad('T6 空态渲染异常', H.emptyErr);
  else if(/还没有足够数据/.test(H.empty||'') && !/class="stat"/.test(H.empty||'')) ok('T6 全新用户显示数据速览空态，不摆 0% / — 误导数字');
  else bad('T6 空态文案或数字格错误', (H.empty||'').slice(0,160));
  if(H.partialErr) bad('T7/T9/T10 部分数据渲染异常', H.partialErr);
  else if(/本周打卡率/.test(H.partial||'') && /7 日均较上周/.test(H.partial||'') && /AI 累计完成轮数/.test(H.partial||'')
          && !/NaN|undefined/.test(H.partial||'') && /0 轮/.test(H.partial||'')) ok('T7/T9/T10 部分数据缺字段不白屏、老数据无轮数显示 0 轮');
  else bad('T7/T9/T10 部分数据或老数据异常', (H.partial||'').slice(0,200));
  if(H.rateEmpty && H.rateEmpty[0]===0 && H.rateEmpty[1]===0 && H.rateP && H.rateP[0]===3 && H.rateP[1]===1) ok('T2 统一口径：0 次打卡 0% / 0%，1 次打卡 → 近 7 天 3% / 近 30 天 1%');
  else bad('T2 打卡率口径错误', JSON.stringify({empty:H.rateEmpty,partial:H.rateP}));
  const homeStale=['历史回顾','还没有历史记录','查看月度复盘','体重趋势与能量收支','本周复盘','阅读本周复盘','月度复盘','<details class="fold">'].filter(t=>(H.partialHome||'').includes(t));
  if(!homeStale.length && /📊 数据速览/.test(H.partialHome||'') && /setView\('__monthly'\)/.test(H.partialHome||'')) ok('T13/T15 首页旧四块与历史长列表零残留，含数据速览与下钻入口');
  else bad('T15 首页仍有旧内容或缺新卡', homeStale.join(',')+' | '+(H.partialHome||'').slice(0,160));
  if(H.longErr) bad('T18 200 天历史渲染异常', H.longErr);
  else if(typeof H.lenDiff==='number' && H.lenDiff<400) ok('T18 首页长度不随 200 天历史增长（差值 '+H.lenDiff+' 字符）');
  else bad('T18 首页仍随历史记录变长', String(H.lenDiff));
  if(H.manaHistory>0 && H.recent>0) ok('T17 体重页 20 天明细 / 模块页打卡日期仍在（未误删）');
  else bad('T17 明细视图被误删', JSON.stringify({m:H.manaHistory,r:H.recent}));
  if(H.monthlyErr) bad('T5 每月统计渲染异常', H.monthlyErr);
  else if(/近 30 天整体打卡率/.test(H.monthly||'')) ok('T5 每月统计补上近 30 天整体打卡率，渲染无异常');
  else bad('T5 每月统计缺新增打卡率', (H.monthly||'').slice(0,160));

  // ===== P2：体重页两段重排 / 数据区精简 / 月报体脂率 行为级判定 =====
  if(ctx.__P2ERR) bad('P2 行为校验脚本异常', ctx.__P2ERR);
  const P2=ctx.__P2||{};
  if(P2.baseErr) bad('T1/T6/T8 体重页与月报实跑异常', P2.baseErr);
  else if(P2.series===3 && P2.bf==='29.8,29.2,28.6') ok('T3/T6 统一取数：3 天记录 / 体脂序列按日期升序且数值正确');
  else bad('T3 序列取数错误', JSON.stringify({s:P2.series,bf:P2.bf}));
  if(P2.orderErr) bad('P2 顺序取索引异常', P2.orderErr);
  else if(Array.isArray(P2.order) && P2.order.length===9 && P2.order.every(x=>x>=0)
     && P2.order.every((x,i)=>i===0||x>P2.order[i-1]) && P2.order[3]<P2.order[4]) ok('T1/AC1 录入区 6 项顺序严格，结算卡在全部 5 张数据卡之前');
  else bad('T1/AC1 体重页顺序错误', JSON.stringify(P2.order));
  if(Array.isArray(P2.removed) && P2.removed.every(x=>x===-1)) ok('AC 四处删除项在体重页零残留');
  else bad('AC 删除项仍有残留', JSON.stringify(P2.removed));
  if(Array.isArray(P2.kept) && P2.kept.every(x=>x>=0)) ok('AC 本周放纵额度卡保留标题/额度/用掉/补记历史');
  else bad('AC 本周放纵额度卡保留区受损', JSON.stringify(P2.kept));
  if(P2.titleCount===1) ok('AC 「本周放纵额度」标题唯一且与内部小标题不重名');
  else bad('AC 「本周放纵额度」标题出现次数异常', P2.titleCount);
  if(P2.firstCard && /⚖️ 记录今日身体指标/.test(P2.firstCard) && !/<svg/.test(P2.firstCard)
     && /onclick="saveBody\(\)"/.test(P2.firstCard) && !/openAntafuImport/.test(P2.firstCard)) ok('T2/AC2 记录卡为第一张、无图表无导入按钮，仅 1 个记录按钮');
  else bad('T2/AC2 记录卡结构错误', (P2.firstCard||'').slice(0,180));
  if(P2.switchErr) bad('T5 趋势切换执行异常', P2.switchErr);
  else if(P2.renders===0 && P2.bDisp==='block' && P2.wDisp==='none' && P2.bBtn==='mini accent') ok('T5/AC5 体脂切换只改 DOM 显隐，render() 调用 0 次');
  else bad('T5 趋势切换口径错误', JSON.stringify({r:P2.renders,b:P2.bDisp,w:P2.wDisp,btn:P2.bBtn}));
  if(!P2.baseErr && /🎯 体脂率/.test(P2.monthly||'') && /29\.8%/.test(P2.monthly||'') && /28\.6%/.test(P2.monthly||'')
     && /1\.2%/.test(P2.monthly||'') && /var\(--good\)/.test(P2.monthly||'') && /最高 ·/.test(P2.monthly||'')) ok('T8/AC6 月报体脂：月初 29.8 / 月末 28.6 / Δ −1.2%（绿）/ 最高最低及日期');
  else bad('T8 月报体脂数值错误', (P2.monthly||'').slice(0,240));
  if(P2.bfEdgeErr) bad('T10/T12 体脂边界执行异常', P2.bfEdgeErr);
  else if(/本月暂无体脂记录/.test(P2.zeroBf||'') && /<b[^>]*>—<\/b><span>本月变化/.test(P2.oneBf||'') && P2.dirty===1) ok('T10/T12 0 条显示空态 / 1 条 Δ 为「—」/ 脏值被过滤');
  else bad('T10/T12 体脂边界错误', JSON.stringify({z:(P2.zeroBf||'').includes('本月暂无体脂记录'),one:/<b[^>]*>—<\/b><span>本月变化/.test(P2.oneBf||''),d:P2.dirty}));
  if(P2.settingsErr) bad('T13 设置保存执行异常', P2.settingsErr);
  else if(P2.goalBf===28 && P2.goalW===60) ok('T13/AC7 closeSettings() 重建 goal 不抹掉目标体脂');
  else bad('T13 目标体脂被抹掉', JSON.stringify({bf:P2.goalBf,w:P2.goalW}));
  if(P2.saveErr) bad('T7 记录身体指标执行异常', P2.saveErr);
  else if(P2.savedW===60.5 && P2.savedBf===28) ok('T7/AC4 无导入按钮下 saveBody() 仍可正常写入');
  else bad('T7 记录写入错误', JSON.stringify({w:P2.savedW,bf:P2.savedBf}));

  // ===== P3：4 处用户自由文本注入面（行为级：实跑渲染 + 模拟点击）=====
  if(ctx.__P3ERR) bad('P3 行为校验脚本异常', ctx.__P3ERR);
  const P3=ctx.__P3||{};
  const BAD_EXPECT = "a');alert(1);//<b>&" + '"';
  if(P3.renderErr) bad('P3 四个容器实跑渲染异常', P3.renderErr);
  else ok('P3 四个容器（心得标签 / 产出标签 / 运动联想 / 食物联想）实跑渲染无异常');
  const P3_FORMS=[
    ['心得标签','take','onclick="takeawayPick(this.dataset.kind,this.dataset.t)"'],
    ['产出标签','out','onclick="setOutTag(this.dataset.t)"'],
    ['运动联想','ex','onclick="fillExercise(this.dataset.n)"'],
    ['食物联想','food','onclick="fillFood(this.dataset.meal,this.dataset.n)"']
  ];
  for(const [nm,key,form] of P3_FORMS){
    const h=P3[key]||'';
    if(h.includes(form) && !h.includes("');alert(") && h.includes('&#39;') && h.includes('&quot;'))
      ok('P3 '+nm+'：用户文本不再拼进 onclick，改走 data-* 且引号/尖括号完整转义');
    else bad('P3 '+nm+' 注入面未收掉', h.slice(0,200));
  }
  if(P3.takeT===BAD_EXPECT && P3.takeKind==='reading' && P3.outT===BAD_EXPECT
     && P3.exN===BAD_EXPECT && P3.foodN===BAD_EXPECT && P3.foodMeal==='dinner')
    ok('P3 浏览器实体解码后 data-* 值 = 用户原文（4 个参数 + kind/meal 均无损）');
  else bad('P3 data-* 取值有损', JSON.stringify({t:P3.takeT,k:P3.takeKind,o:P3.outT,e:P3.exN,f:P3.foodN,m:P3.foodMeal}));
  if(P3.clickErr) bad('P3 模拟点击执行异常', P3.clickErr);
  else if(P3.picked===BAD_EXPECT && P3.tagState===BAD_EXPECT && P3.exVal===BAD_EXPECT && P3.foodVal===BAD_EXPECT)
    ok('P3 实跑点击：4 个函数行为与改前一致（标签写入 / 筛选 / 输入框回填）');
  else bad('P3 点击后行为不一致', JSON.stringify({pick:P3.picked,tag:P3.tagState,ex:P3.exVal,food:P3.foodVal}));

  // ===== T35/T36/R6 行为级判定（v2026-12-30a）=====
  if(ctx.__T35ERR) bad('T35 脚本执行异常', ctx.__T35ERR);
  const T=ctx.__T35||{};
  if(T.err) bad('T35 行为级异常', T.err);
  else {
    const e=T.ex||{};
    if(e.exerciseN===2) ok('T35 运动次数 = 当月 trainDone 天数（2）');
    else bad('T35 运动次数错误', e.exerciseN);
    if(e.sleepAvgMin===430 && e.sleepN===3) ok('T35 平均睡眠时长 = 430 分钟（7h10分钟，3 天有效，旧 sleepDur 兼容且非法值跳过）');
    else bad('T35 平均睡眠时长错误', JSON.stringify(e));
    if(e.sleepLateN===2 && e.sleepRecN===4) ok('T35 超 1 点入睡 = 2 / 4 天（01:00–05:59，00:59 不计）');
    else bad('T35 超 1 点入睡错误', JSON.stringify(e));
    if(e.intakeAvg===2167 && e.intakeN===3 && e.over3000N===1) ok('T35 日均摄入 2167 kcal、超 3000 大卡 1 次（3000 整不计）');
    else bad('T35 日均摄入/超 3000 错误', JSON.stringify(e));
    if(e.freeN===1 && e.freeIntakeAvg===300 && e.freeIntakeN===1) ok('T35 放纵 1 次、放纵日摄入 300 kcal');
    else bad('T35 放纵统计错误', JSON.stringify(e));
    const m=T.monthly||'';
    if(['月初体重','月末体重','本月变化','目标体重','运动次数','平均睡眠时长','超 1 点入睡','日均摄入量','超 3000 大卡','放纵次数','放纵日摄入','−0.4kg','还差 <b>1.1kg</b>','7h10分钟'].every(k=>m.includes(k)))
      ok('T35 每月统计渲染含体重月报与全部新增指标（平均睡眠 7h10分钟）');
    else bad('T35 每月统计渲染缺项', m.slice(0,200));
    if(T.savedSleepMin===417 && T.savedSleepDur===undefined && T.savedSleepTime==='01:20' && T.savedDone===true)
      ok('T36 saveBody 6 时 57 分 = 417 分钟持久化且不影响 t.done');
    else bad('T36 saveBody 睡眠写入异常', JSON.stringify(T));
    if(T.clearedSleepMin===undefined && T.clearedSleepDur===undefined && T.clearedSleepTime===undefined)
      ok('T36 非法睡眠/入睡时间清空对应字段');
    else bad('T36 非法睡眠未清空', JSON.stringify(T));
    if(T.pork && T.pork.kcal===300 && T.pork.qty===1)
      ok('R6 「五花肉炒包菜」= 300 kcal ×1（中文数字「五」不再当份数）');
    else bad('R6 中文数字菜名仍被放大', JSON.stringify(T.pork));
    if(T.pork2 && T.pork2.kcal===600 && T.pork2.qty===2) ok('R6 「五花肉炒包菜 2 份」= 600 kcal');
    else bad('R6 显式份数回归失败', JSON.stringify(T.pork2));
    if(T.salmon && T.salmon.qty===1 && T.salmon.kcal===200) ok('R6 「三文鱼」= 200 kcal ×1');
    else bad('R6 三文鱼回归失败', JSON.stringify(T.salmon));
    if(T.eggs && T.eggs.qty===2 && T.eggs.kcal===140) ok('R6 「2个鸡蛋」= 140 kcal ×2（既有口径不变）');
    else bad('R6 量词份数回归失败', JSON.stringify(T.eggs));
  }

  // ===== R7 行为级判定（v2026-12-30b）=====
  if(ctx.__T37ERR) bad('R7 脚本执行异常', ctx.__T37ERR);
  const R7=ctx.__T37||{};
  if(R7.err) bad('R7 行为级异常', R7.err);
  else {
    const dec=R7.dec||'', nov=R7.nov||'', all=R7.allHidden||'';
    if(R7.pagesDec===40 && dec.includes('+40 页'))
      ok('R7 月报总页数口径不变（本月阅读页数 +40 页）');
    else bad('R7 总页数口径被误改', R7.pagesDec);
    if(dec.includes('爱弥儿') && dec.includes('本月读完')
       && !dec.includes('深奥的简洁') && !dec.includes('生活的代价')
       && dec.includes('已隐藏 2 本'))
      ok('R7 2026-12 明细隐藏 10/30 与 11/27 读完的书，保留在读与当月读完的书');
    else bad('R7 2026-12 明细过滤异常', dec.slice(dec.indexOf('各书目'), dec.indexOf('各书目')+700));
    if(nov.includes('生活的代价') && nov.includes('爱弥儿')
       && !nov.includes('深奥的简洁') && nov.includes('已隐藏 1 本'))
      ok('R7 2026-11 明细显示 11/27 读完当月、隐藏 10/30 已读完');
    else bad('R7 2026-11 明细过滤异常', nov.slice(nov.indexOf('各书目'), nov.indexOf('各书目')+700));
    if(R7.noDate===false) ok('R7 缺 finishedDate 的书保守保留，不误隐藏');
    else bad('R7 缺日期书被误隐藏', R7.noDate);
    if(!all.includes('class="bookpages"') && all.includes('本月阅读页数'))
      ok('R7 全部书目隐藏时仅隐藏明细块，汇总 3 格仍显示');
    else bad('R7 全隐藏空态异常', all.slice(all.indexOf('阅读页数'), all.indexOf('阅读页数')+500));
    if(R7.errSafe===0 && R7.errRender>0) ok('R7 readingFinished/readingBooks 为 null 时安全降级');
    else bad('R7 异常输入未降级', JSON.stringify({safe:R7.errSafe,len:R7.errRender}));
  }

  // ===== O1/O2/O3 行为级判定（v2026-12-30c）=====
  if(ctx.__T38ERR) bad('O1/O2/O3 脚本执行异常', ctx.__T38ERR);
  const R8=ctx.__T38||{};
  if(R8.err) bad('O1/O2/O3 行为级异常', R8.err);
  else {
    const b0=R8.b0||{}, o3=R8.o3||{};
    if(b0.finished===true && /^\d{4}-\d{2}-\d{2}$/.test(String(b0.finishedDate||''))
       && R8.shelf && R8.shelf.includes('打卡读完书'))
      ok('O1 每日打卡填满页数自动写 finished / finishedDate 并进已读书架');
    else bad('O1 打卡完读未落库', JSON.stringify({b0:b0,shelf:R8.shelf}));
    if(R8.celebCalls===0 && R8.finishCalls===1)
      ok('O2 无待执行打卡动作时仅单弹窗提示完读，不叠第二层');
    else bad('O2 完读弹窗叠加或缺失', JSON.stringify({c:R8.celebCalls,f:R8.finishCalls,fin:R8.lastFins}));
    if(R8.againCalls===0 && R8.againFinishCalls===1 && R8.againDate===b0.finishedDate)
      ok('O1 已完读书再打卡不重复提示且保留原 finishedDate');
    else bad('O1 重复完读提示或日期被改', JSON.stringify({c:R8.againCalls,f:R8.againFinishCalls,date:R8.againDate}));
    if(R8.rollbackFinished===false && R8.rollbackShelf && !R8.rollbackShelf.includes('打卡读完书'))
      ok('O1 页数回退自动撤销完读并移出已读书架');
    else bad('O1 回退未撤销完读', JSON.stringify({f:R8.rollbackFinished,s:R8.rollbackShelf}));
    if(R8.actionCelebCalls===1 && R8.actionFinishCalls===0 && R8.actionFins && R8.actionFins[0]==='打卡读完书'
       && R8.done===true)
      ok('O2 打卡流程合并单弹窗且不丢打卡状态');
    else bad('O2 打卡流程庆祝异常', JSON.stringify({c:R8.actionCelebCalls,f:R8.actionFinishCalls,fin:R8.actionFins,done:R8.done}));
    if(o3.startV===200 && o3.endV===220 && o3.pages===20
       && o3.startKeys.length===1 && o3.endKeys.length===1)
      ok('O3 月报汇总与明细同口径：+20 页，已读完书存量页数不再混入');
    else bad('O3 汇总仍混入已读完书', JSON.stringify(o3));
  }

  // ===== O4 行为级判定（v2026-12-30d）=====
  if(ctx.__T39ERR) bad('O4 脚本执行异常', ctx.__T39ERR);
  const R9=ctx.__T39||{};
  if(R9.err) bad('O4 行为级异常', R9.err);
  else {
    const h=R9.html||'', m=R9.mana||'', e=R9.empty||'';
    const cnt=(s,k)=>(s.match(new RegExp(k,'g'))||[]).length;
    if(h.includes('近 4 周平均 <b>7h12分钟</b>（5 天有记录）') && h.includes('不足 7 小时 2 天'))
      ok('O4 4 周均值 7h12分钟 / 5 天有效 / 不足 7 小时 2 天（非法值、旧 sleepDur 与未来日期处理正确）');
    else bad('O4 汇总统计异常', h.slice(0,400));
    if(cnt(h,'sl-low')===1 && cnt(h,'sl-mid')===1 && cnt(h,'sl-ok')===2 && cnt(h,'sl-long')===1)
      ok('O4 睡眠时长四档着色正确（<6h / 6–7h / 7–9h / ≥9h 等价分钟阈值）');
    else bad('O4 档位着色异常', JSON.stringify({lo:cnt(h,'sl-low'),mid:cnt(h,'sl-mid'),ok:cnt(h,'sl-ok'),long:cnt(h,'sl-long')}));
    if(m.includes('😴 睡眠时长周视图（近 4 周）') && m.includes('近 4 周平均 <b>7h12分钟</b>'))
      ok('O4 体重页已挂载睡眠时长周视图');
    else bad('O4 体重页未挂载周视图', m.slice(m.indexOf('训练打卡周视图'), m.indexOf('训练打卡周视图')+300));
    if(e.includes('暂无睡眠时长记录') && cnt(e,'sl-')===0)
      ok('O4 无记录空态正确，不显示 0h');
    else bad('O4 空态异常', e.slice(0,300));
  }

  // ===== O5 行为级判定（v2026-12-30e）=====
  if(ctx.__T40ERR) bad('O5 脚本执行异常', ctx.__T40ERR);
  const R10=ctx.__T40||{};
  if(R10.err) bad('O5 行为级异常', R10.err);
  else {
    if(R10.fmt417==='6h57分钟' && R10.fmt420==='7h' && R10.fmtNull==='—')
      ok('O5 fmtSleep 格式化：417分→6h57分钟、420分→7h、null→—');
    else bad('O5 格式化异常', JSON.stringify({a:R10.fmt417,b:R10.fmt420,c:R10.fmtNull}));
    if(R10.compat===417 && R10.badMin===null)
      ok('O5 旧 sleepDur=6.95 自动换算 417 分钟，非法 sleepMin 跳过');
    else bad('O5 兼容换算异常', JSON.stringify({c:R10.compat,b:R10.badMin}));
    if((R10.hist||'').includes('睡眠</span><span>6h57分钟 · 01:20 入睡'))
      ok('O5 历史回顾按 6h57分钟 显示');
    else bad('O5 历史回顾显示异常', (R10.hist||'').slice(-400));
    if((R10.mana||'').includes('id="sleepHourInput"') && (R10.mana||'').includes('id="sleepMinInput"')
       && (R10.mana||'').includes('value="6"') && (R10.mana||'').includes('value="57"'))
      ok('O5 录入格改为小时+分钟双输入且回填 6 / 57');
    else bad('O5 录入格回填异常', (R10.mana||'').slice(0,300));
    if((R10.week||'').includes(' · 6h57分钟'))
      ok('O5 周视图格子 title 按 6h57分钟 显示');
    else bad('O5 周视图 title 异常', (R10.week||'').slice(0,400));
    if((R10.csv||'').includes('睡眠时长') && (R10.csv||'').includes('6h57分钟')
       && (R10.csv||'').split('\r\n')[0].split(',').length===9)
      ok('O5 CSV 列名改「睡眠时长」且值为 6h57分钟、列数仍为 9');
    else bad('O5 CSV 异常', (R10.csv||'').slice(0,300));
    if(R10.m1440===1440 && R10.mOnly57===57 && R10.mOnly7===420)
      ok('O5 saveBody 边界：24时0分=1440、只填57分=57、只填7时=420');
    else bad('O5 saveBody 边界异常', JSON.stringify({a:R10.m1440,b:R10.mOnly57,c:R10.mOnly7}));
  }

  // ===== 饮食录入行为级判定：数字带重量/容积单位绝不乘份数（v2026-11-18a） =====
  if(ctx.__FERR) bad('饮食录入校验脚本异常', ctx.__FERR);
  const F=ctx.__F||{};
  if(F.err) bad('matchFood 执行异常', F.err);
  else if(F.g && F.g.food && F.g.food.n==='鸡胸肉' && F.g.kcal===67 && F.g.qty===0.5
     && F.gPre && F.gPre.food && F.gPre.food.n==='鸡胸肉' && F.gPre.kcal===67)
    ok('T19 「50g鸡胸肉」按 100g 基准换算 = 67 kcal，单位在前后缀均不乘 50');
  else bad('T19 带单位数字仍被当份数乘', JSON.stringify({g:F.g,pre:F.gPre}));
  if(F.ml && F.ml.food && F.ml.food.n==='牛奶' && F.ml.kcal===162 && F.ml.qty===1.2)
    ok('T19 「牛奶300ml」按 250ml 基准换算 = 162 kcal');
  else bad('T19 ml 换算错误', JSON.stringify(F.ml));
  if(F.half && F.half.food && F.half.food.n==='酸奶' && F.half.kcal===50 && F.half.qty===0.5)
    ok('T19 「酸奶0.5」仍= 半份 50 kcal（原口径不变）');
  else bad('T19 小数份数口径被破坏', JSON.stringify(F.half));
  if(F.kcal && F.kcal.kcal===300 && F.kcal.kcalOverride)
    ok('T19 「米饭 300」仍= 直接热量 300 kcal（原口径不变）');
  else bad('T19 直接热量口径被破坏', JSON.stringify(F.kcal));
  if(F.cnt && F.cnt.kcal===140 && F.cnt.qty===2)
    ok('T19 「2个鸡蛋」仍= 2 份 140 kcal（原口径不变）');
  else bad('T19 量词份数口径被破坏', JSON.stringify(F.cnt));
  if(F.noml && F.noml.kcal===140 && F.noml.qty===1)
    ok('T19 「可乐330ml」单位与库基准一致 → 1 瓶 140 kcal');
  else bad('T19 330ml 可乐口径错误', JSON.stringify(F.noml));
  if(F.nut && F.nut.kcal===360 && F.nut.qty===2)
    ok('T19 「坚果60g」按 30g/份换算 = 360 kcal');
  else bad('T19 30g 基准换算错误', JSON.stringify(F.nut));
  if(F.custom && F.custom.custom && F.custom.kcal===120 && F.custom.name==='蛋白粉')
    ok('T19 「蛋白粉 120」自定义热量路径不变');
  else bad('T19 自定义热量路径被破坏', JSON.stringify(F.custom));
  if(F.greek && F.greek.food && F.greek.food.n==='希腊酸奶' && F.greek.kcal===50)
    ok('T19 长名食物优先匹配：「希腊酸奶 50g」= 50 kcal');
  else bad('T19 长名匹配被破坏', JSON.stringify(F.greek));

  // ===== 自定义基准迁移与换算行为级判定（v2026-11-18b） =====
  if(ctx.__MERR) bad('自定义基准迁移校验脚本异常', ctx.__MERR);
  const M=ctx.__M||{};
  if(M.err) bad('迁移/换算执行异常', M.err);
  else{
    if(M.food0 && M.food0.n==='腰果' && M.food0.k===595 && M.food0.u==='100g')
      ok('T20 食物脏条目迁移：腰果42g+250 → 腰果 595kcal/100g');
    else bad('T20 食物迁移错误', JSON.stringify(M.food0));
    if(M.ex0 && M.ex0.n==='椭圆机' && M.ex0.k===5.95 && M.ex0.u==='分钟')
      ok('T20 运动脏条目迁移：椭圆机42分钟+250 → 椭圆机 5.95kcal/分钟');
    else bad('T20 运动迁移错误', JSON.stringify(M.ex0));
    if(M.idempotent) ok('T20 迁移幂等：二次执行数据不变');
    else bad('T20 迁移不幂等');
    if(M.g && M.g.food && M.g.food.n==='腰果' && M.g.kcal===250 && M.g.qty===0.42)
      ok('T20 「腰果42g」自动换算 = 250 kcal（不再 250×42）');
    else bad('T20 腰果42g 换算错误', JSON.stringify(M.g));
    if(M.g84 && M.g84.kcal===500) ok('T20 「腰果 84g」= 500 kcal（线性换算）');
    else bad('T20 腰果84g 换算错误', JSON.stringify(M.g84));
    if(M.e42 && M.e42.min===42 && M.e42.kcal===250 && M.e42.ex && M.e42.ex.n==='椭圆机')
      ok('T20 「椭圆机 42分钟」命中自定义 = 250 kcal（不再掉回内置 MET）');
    else bad('T20 椭圆机42分钟 命中错误', JSON.stringify(M.e42));
    if(M.e84 && M.e84.min===84 && M.e84.kcal===500) ok('T20 「椭圆机 84分钟」= 500 kcal（按分钟归一化）');
    else bad('T20 椭圆机84分钟 换算错误', JSON.stringify(M.e84));
    if(M.eKc && M.eKc.kcal===250 && M.eKc.custom) ok('T20 「椭圆机 250大卡」显式热量仍优先 = 250 kcal');
    else bad('T20 显式热量优先级被破坏', JSON.stringify(M.eKc));

    // ===== T21：v2026-11-18c 脏条目防御 / 展示数量 / 边界 =====
    if(M.dirtyFood && M.dirtyFood.kcal===250 && M.dirtyFood.qty===1 && M.dirtyFood.dirtyGuard)
      ok('T21 脏条目残留防御：库内「腰果42g」+「腰果」共存，输入腰果42g = 250（不再 10500）');
    else bad('T21 脏食物条目防御失效', JSON.stringify(M.dirtyFood));
    if(M.dirtyEx && M.dirtyEx.kcal===250 && M.dirtyEx.dirtyGuard)
      ok('T21 脏运动条目防御：残留「椭圆机42分钟」输入 = 250（不再按分钟放大）');
    else bad('T21 脏运动条目防御失效', JSON.stringify(M.dirtyEx));
    if(M.dirtyExSp && M.dirtyExSp.kcal===250 && M.dirtyExSp.dirtyGuard)
      ok('T21 脏运动条目防御：带空格「椭圆机 42分钟」也能命中脏条目 = 250');
    else bad('T21 带空格脏运动条目防御失效', JSON.stringify(M.dirtyExSp));
    if(M.shown && M.shown.shownAmt==='50g' && M.shown.kcal===298)
      ok('T21 展示数量字段：腰果50g → shownAmt=50g / 298 kcal（预览显示实际克数）');
    else bad('T21 食物展示数量字段错误', JSON.stringify(M.shown));
    if(M.shownMl && M.shownMl.shownAmt==='300ml' && M.shownMl.kcal===162)
      ok('T21 展示数量字段：牛奶300ml → shownAmt=300ml / 162 kcal');
    else bad('T21 毫升展示数量字段错误', JSON.stringify(M.shownMl));
    if(M.mixKcal && M.mixKcal.kcal===300 && M.mixKcal.explicitKcal)
      ok('T21 显式热量优先：腰果42g300kcal → 300（不再被 42g 吞掉）');
    else bad('T21 显式热量混写优先级错误', JSON.stringify(M.mixKcal));
    if(M.intQty && M.intQty.kcal===595 && M.intQty.qty===1)
      ok('T21 按克食物整数份数钳制：腰果 2 → 595（不再 1190）');
    else bad('T21 整数份数钳制错误', JSON.stringify(M.intQty));
    if(M.neg && M.neg.kcal===595 && M.neg.qty===1)
      ok('T21 负数守卫：腰果-5g → 595（不再 30）');
    else bad('T21 负数守卫错误', JSON.stringify(M.neg));
    if(M.cnQty && M.cnQty.kcal===595 && M.cnQty.qty===1)
      ok('T21 中文量词钳制：腰果 12个 → 595（不再 7140）');
    else bad('T21 中文量词钳制错误', JSON.stringify(M.cnQty));
    if(M.badMigrate && M.badMigrate.k!=null && Number.isFinite(M.badMigrate.k))
      ok('T21 迁移非法基准：腰果0g 不产生 null（保留原样待重录）');
    else bad('T21 迁移非法基准产生了 null', JSON.stringify(M.badMigrate));
    // T26：运动默认时长后置与估算备注（v18d 重放）
    if(M.ePer && M.ePer.min===0 && M.ePer.kcal===25 && !M.ePer.estMin)
      ok('T26 按次固定自定义「热身」→ min=0 / 25kcal，不假补 30 分钟');
    else bad('T26 按次固定运动仍被补时长', JSON.stringify(M.ePer));
    if(M.ePerKc && M.ePerKc.min===0 && M.ePerKc.kcal===25 && !M.ePerKc.estMin)
      ok('T26 显式热量「热身 25kcal」→ min=0 / 25kcal，无估算标记');
    else bad('T26 显式热量运动时长异常', JSON.stringify(M.ePerKc));
    if(M.eBuiltin && M.eBuiltin.min===30 && M.eBuiltin.estMin===true)
      ok('T26 内置「跑步」无时长 → 默认 30 分钟 + estMin 备注标记');
    else bad('T26 内置运动默认时长/标记错误', JSON.stringify(M.eBuiltin));
    if(M.eBuiltinMin && M.eBuiltinMin.min===40 && !M.eBuiltinMin.estMin)
      ok('T26 真填时长「跑步 40分钟」→ 40 分钟、无估算标记');
    else bad('T26 真填时长被误标估算', JSON.stringify(M.eBuiltinMin));
    if(M.ePerMin && M.ePerMin.min===30 && M.ePerMin.estMin===true && M.ePerMin.perMin===true)
      ok('T26 自定义按分钟「椭圆机」无时长 → 默认 30 + estMin + perMin');
    else bad('T26 自定义按分钟默认时长错误', JSON.stringify(M.ePerMin));
  }

  // ===== 力量明细（v2026-12-04）=====
  if(ctx.__SERR) bad('力量明细校验脚本异常', ctx.__SERR);
  const S=ctx.__S||{};
  if(S.err) bad('力量明细执行异常', S.err);
  else{
    if(S.pull===true && S.row===true && S.squat===true)
      ok('T27 库内力量动作判定：绳索面拉 / 坐姿绳索划船 / 负重深蹲');
    else bad('T27 库内力量动作判定错误', JSON.stringify({pull:S.pull,row:S.row,squat:S.squat}));
    if(S.run===false && S.zumba===false)
      ok('T27 有氧/操课不判为力量：跑步 / 跳舞');
    else bad('T27 有氧误判为力量', JSON.stringify({run:S.run,zumba:S.zumba}));
    if(S.kcalPlain===S.kcalExpect)
      ok('T27 热量口径不变：绳索面拉 30分钟 = MET 3.5×体重×30÷60');
    else bad('T27 热量被明细改动', JSON.stringify({got:S.kcalPlain,expect:S.kcalExpect}));
    if(S.rec && S.rec.sets===4 && S.rec.reps===15 && S.rec.wt===15)
      ok('T27 明细字段可附加：sets/reps/wt 写入运动记录');
    else bad('T27 明细字段附加失败', JSON.stringify(S.rec));
    if(S.rec2 && S.rec2.sets===undefined && S.rec2.reps===undefined && S.rec2.wt===undefined)
      ok('T27 空明细不写字段：留空提交无 sets/reps/wt');
    else bad('T27 空明细误写字段', JSON.stringify(S.rec2));
    if(S.rec3 && S.rec3.sets===undefined && S.rec3.reps===undefined && S.rec3.wt===undefined)
      ok('T27 有氧路径不附加明细：strMode=none 时 DOM 有值也不写');
    else bad('T27 有氧路径误带明细', JSON.stringify(S.rec3));
    if(S.label1===' · 4×15 @15kg' && S.label2===' · 4组' && S.label3==='')
      ok('T27 回显格式：4×15 @15kg / 单项 / 空');
    else bad('T27 回显格式错误', JSON.stringify({a:S.label1,b:S.label2,c:S.label3}));
    if(S.labelOld==='')
      ok('T27 历史记录缺字段不报错：strengthDetailStr 返回空');
    else bad('T27 历史缺字段回显异常', S.labelOld);
  }

  // ===== T22：晚餐正经饭模块（v2026-11-24a） =====
  if(ctx.__DERR) bad('晚餐正经饭模块校验脚本异常', ctx.__DERR);
  const D=ctx.__D||{};
  if(D.err) bad('晚餐正经饭模块执行异常', D.err);
  else{
    if(D.blank===undefined) ok('T22 三态：无字段记录 = 未填（不等于 false）');
    else bad('T22 三态判定错误（无字段应为未填）', JSON.stringify(D.blank));
    if(D.afterOk===true) ok('T22 点✓ → 达标(true)');
    else bad('T22 点✓未记为达标', JSON.stringify(D.afterOk));
    if(D.afterCancelOk===undefined) ok('T22 再点✓取消 → 回未填（不落到 false）');
    else bad('T22 取消✓未回未填', JSON.stringify(D.afterCancelOk));
    if(D.afterNo===false) ok('T22 点✗ → 未达标(false)');
    else bad('T22 点✗未记为未达标', JSON.stringify(D.afterNo));
    if(D.afterCancelNo===undefined) ok('T22 再点✗取消 → 回未填');
    else bad('T22 取消✗未回未填', JSON.stringify(D.afterCancelNo));
    if(typeof D.ts==='number' && D.ts>0) ok('T22 勾选后刷新 ts（供 last-write-wins 同步删除）');
    else bad('T22 勾选后未刷新 ts', JSON.stringify(D.ts));
    if(D.ntTypes==='normal,alone,travel,emotion') ok('T22 晚型四档齐全：日常/独处/赶路/情绪');
    else bad('T22 晚型档位异常', D.ntTypes);
    if(D.ntBad==='normal') ok('T22 非法晚型 fallback 到 normal');
    else bad('T22 非法晚型未 fallback', D.ntBad);
    if(D.noteLen===50) ok('T22 备注裁剪到 50 字');
    else bad('T22 备注未裁剪', JSON.stringify(D.noteLen));
    if(D.okN===2 && D.noN===1) ok('T22 统计只计已填：2 达标 + 1 未达标，未填的不计');
    else bad('T22 统计已填天数错误', JSON.stringify({okN:D.okN,noN:D.noN}));
    if(D.okKcal===1200 && D.noKcal===2000) ok('T22 交叉对比：达标日均 1200 / 未达标日均 2000');
    else bad('T22 交叉对比热量错误', JSON.stringify({ok:D.okKcal,no:D.noKcal}));
    if(D.weekFilled===D.expectedDays && D.weekDays===D.expectedDays && D.weekRate===Math.round(1/D.expectedDays*100)) ok('T22 本周达标率分母=已过自然天数（未填按未达标）');
    else bad('T22 本周达标率分母错误', JSON.stringify({filled:D.weekFilled,days:D.weekDays,expected:D.expectedDays,rate:D.weekRate}));
    if(D.weekDays2===D.expectedDays && D.weekOk2===Math.min(2,D.expectedDays-1)) ok('T22 混合场景：分子仅计✓、分母仍自然天数');
    else bad('T22 混合场景统计错误', JSON.stringify({ok:D.weekOk2,days:D.weekDays2,rate:D.weekRate2}));
    if(D.streak===3) ok('T22 最长连续未达标 = 3 天');
    else bad('T22 最长连续未达标计算错误', JSON.stringify(D.streak));
    if(D.noStatsFn && D.emptyHtml==='') ok('T22 晚餐正经饭·统计卡已删除');
    else bad('T22 晚餐正经饭·统计卡仍存在');
    if(D.blockHtml && !D.blockHtml.includes('防今晚爆食') && !D.blockHtml.includes('今晚这顿怎么吃'))
      ok('T22 卡片已移除建议区与场景提示');
    else bad('T22 卡片建议区仍有残留');
    if(D.noteTrim && D.noteOut && D.noteOut.length===1) ok('T22 原因写入产出池：去空格、来源 dinner、单日一条');
    else bad('T22 原因写入产出池失败', JSON.stringify(D.noteOut));
    if(D.noteOutCleared===false) ok('T22 清空原因时产出同步移除');
    else bad('T22 清空原因未移除产出');
    if(D.migN===1 && D.migIdem===1) ok('T22 历史原因迁移：只迁非空记录且幂等不重复');
    else bad('T22 历史原因迁移错误', JSON.stringify({n:D.migN,idem:D.migIdem}));
    if(D.mkOk===true && D.mkReason && D.mkReason[0]==='补记的原因') ok('T22 单日补记：指定日期写✓且原因进产出池');
    else bad('T22 单日补记失败', JSON.stringify({ok:D.mkOk,reason:D.mkReason}));
    if(D.mkFuture===false && D.mkFutureNote===false) ok('T22 补记拒绝未来日期');
    else bad('T22 未来日期未被拒绝', JSON.stringify({d:D.mkFuture,n:D.mkFutureNote}));
    if(D.batchMon===true && D.batchSkip===false && D.batchN>=1) ok('T22 批量补✓：只补未填、已标✗不覆盖');
    else bad('T22 批量补记错误', JSON.stringify({n:D.batchN,mon:D.batchMon,skip:D.batchSkip}));
    if(D.batchFuture===0) ok('T22 批量补记拒绝越过今天');
    else bad('T22 批量补记未来日期未拒绝', String(D.batchFuture));
    if(D.nAllFilled===0 && /无需补记/.test(D.allFilledToast||'')) ok('T22 批量补记全已填时给出明确 toast');
    else bad('T22 批量补记全已填时缺 toast', JSON.stringify({n:D.nAllFilled,toast:D.allFilledToast}));

    // ===== T30：雅思补卡（v2026-12-04） =====
    if(D.imPicks && D.imPicks.length===2 && D.imDone && D.imWeek && D.imTop) ok('T30 雅思补卡：menu 写入后 r.done / 周视图 / 顶部统计一致');
    else bad('T30 雅思补卡口径不一致', JSON.stringify({picks:D.imPicks,done:D.imDone,week:D.imWeek,top:D.imTop}));
    if(D.imParts && D.imParts.l && D.imParts.r && !D.imParts.s) ok('T30 parts 映射：听→listening、读→reading，说不误写');
    else bad('T30 parts 映射失败', JSON.stringify(D.imParts));
    if(D.imWordNoParts===0) ok('T30 单词项 tag 为空，不写 parts');
    else bad('T30 单词项误写 parts', String(D.imWordNoParts));
    if(D.imBefore && D.imBefore.top===false && D.imBefore.week===true && D.imFixed===1 && D.imAfter && D.imAfter.top===true && D.imFixedAgain===0)
      ok('T31 迁移修复 r.done 分叉且幂等（周视图与顶部统计对齐）');
    else bad('T31 迁移修复失败', JSON.stringify({before:D.imBefore,fixed:D.imFixed,after:D.imAfter,again:D.imFixedAgain}));
    if(D.imMenuLen===10 && D.imCatLen===1) ok('T32 菜单精简为 10 项 / 1 类（简历+手册已删）');
    else bad('T32 菜单数量不符', JSON.stringify({menu:D.imMenuLen,cats:D.imCatLen}));
    if(D.mkBefore && D.mkBefore.week===false && D.mkBefore.top===false && D.mkAfter
       && D.mkAfter.week===true && D.mkAfter.top===true
       && D.mkAfter.picks.join(',')==='1,6' && D.mkAfter.done6
       && D.mkAfter.note1==='原有笔记' && D.mkAfter.note6==='补勾笔记'
       && D.mkAfter.partsR) ok('T33 单日补卡：有 picks 未打勾可补，保留原笔记、合并去重≤2、同步 parts、周视图与顶部一致');
    else bad('T33 单日补卡口径失败', JSON.stringify({before:D.mkBefore,after:D.mkAfter}));
    if(D.mkReject && /已完成打卡/.test(D.mkReject.toast||'') && D.mkReject.note1==='原有笔记')
      ok('T33 已全 done 日拒绝补卡且不覆盖笔记');
    else bad('T33 已全 done 日拒绝失败', JSON.stringify(D.mkReject));
    const B=D.mkBatch||{};
    if(B.doneNote==='原笔记' && B.halfPicks && B.halfPicks.join(',')==='6,3'
       && B.halfWeek===true && B.halfTop===true && B.halfNote==='半途笔记'
       && B.halfPartsR===true && B.halfPartsS===true
       && B.blankPicks && B.blankPicks.join(',')==='10' && B.blankWeek===true && B.blankTop===true
       && /跳过 1 天已完成/.test(B.toast||''))
      ok('T33 批量补卡：已完成跳过、半途补勾已选项不追加保底项、空白日补保底项，四处口径一致');
    else bad('T33 批量补卡口径失败', JSON.stringify(B));

    // ===== T23：三选一菜单 + 放纵额度 + 统计（v2026-11-24b） =====
    if(ctx.__V2ERR) bad('三选一/额度模块校验脚本异常', ctx.__V2ERR);
    const V=ctx.__V2||{};
    if(V.err) bad('T23 内部执行异常', V.err);
    else{
      if(/^\d{4}-W\d{2}$/.test(V.wId||'')) ok('T23 ISO 周号格式正确：'+V.wId);
      else bad('T23 ISO 周号格式错误', V.wId);
      if(V.wBad==='') ok('T23 非法日期的周号返回空（不崩）');
      else bad('T23 非法日期未返回空', V.wBad);
      if(V.menuDeleted) ok('T23 本周晚餐三选一整套函数已删除（UI/编辑/读取）');
      else bad('T23 三选一函数仍有残留');
      if(V.useBefore===false && V.useAfter===true && V.freeDay && V.freeDate)
        ok('T23 用掉额度：used=true + 当天 freeMeal + 记日期');
      else bad('T23 用掉额度字段不完整', JSON.stringify({before:V.useBefore,after:V.useAfter,day:V.freeDay,date:V.freeDate}));
      if(V.undoAfter===false && V.undoDay===true)
        ok('T23 本周内撤销：两字段一起回退（used=false + 删当天标记）');
      else bad('T23 撤销未一起回退', JSON.stringify({used:V.undoAfter,dayCleared:V.undoDay}));
      if(V.weekReset) ok('T23 跨周自动重置额度（旧周 → 本周 0/1）');
      else bad('T23 跨周未重置');
      if(V.freeAvg===2150 && V.freeN===2) ok('T23 统计：放纵日均 2150（2 天）');
      else bad('T23 放纵日均错误', JSON.stringify({avg:V.freeAvg,n:V.freeN}));
      if(V.normalAvg===1650 && V.normalN===3) ok('T23 统计：普通日均 1650（3 天）');
      else bad('T23 普通日均错误', JSON.stringify({avg:V.normalAvg,n:V.normalN}));
      if(V.weeks===4) ok('T23 统计：每周使用次数覆盖近 4 周');
      else bad('T23 周数错误', V.weeks);
      if(V.afterAvg!=null && V.afterN>0) ok('T23 统计：放纵后 3 天日均有值（'+V.afterAvg+'，'+V.afterN+'天）');
      else bad('T23 放纵后 3 天统计异常', JSON.stringify({avg:V.afterAvg,n:V.afterN}));
      if(V.statHtml && V.statHtml.includes('放纵日 vs 普通日热量差') && V.statHtml.includes('放纵后 3 天热量'))
        ok('T23 统计卡三项标题齐全');
      else bad('T23 统计卡标题缺失');
      if(V.emptyStat && V.emptyStat.includes('—')) ok('T23 空态统计卡显示 — 不崩');
      else bad('T23 空态统计卡异常');
      if(V.menuEmpty==='') ok('T23 三选一空态入口已移除');
      else bad('T23 三选一空态仍存在');
    }

    // ===== T24：训练计划 v2026-11-25 更新 =====
    if(ctx.__TRERR) bad('训练计划校验脚本异常', ctx.__TRERR);
    const R=ctx.__TR||{};
    if(R.err) bad('T24 内部执行异常', R.err);
    else{
      if(R.titles==='周一：下肢力量|周二：上肢拉力量|周三：操课（没课就练下肢）|周四：有氧|周五：上肢拉力量|周六：操课 / 休息|周日：操课')
        ok('T24 七天标题按 11-25 版更新');
      else bad('T24 七天标题不符', R.titles);
      if(R.mon&&R.mon.includes('动态热身 5 分钟（下肢）')&&R.mon.includes('史密斯机深蹲')&&R.mon.includes('保加利亚分腿蹲')&&R.mon.includes('坐姿弯举机')&&R.mon.includes('髋外展机')&&R.mon.includes('站立拉伸'))
        ok('T24 周一：下肢力量含热身/深蹲/分腿蹲/弯举机/外展机/拉伸');
      else bad('T24 周一动作缺失', R.mon);
      if(R.tue&&R.tue.includes('动态热身 5 分钟（上肢）')&&R.tue.includes('器械推胸 2×12-15')&&!R.tue.includes('操课'))
        ok('T24 周二：上肢拉力量（含推胸、去掉操课）');
      else bad('T24 周二动作不符', R.tue);
      if(R.thu&&R.thu.includes('坡度走 30-35 分钟')&&!R.thu.includes('操课'))
        ok('T24 周四：有氧（坡度走 30-35、去掉操课）');
      else bad('T24 周四动作不符', R.thu);
      if(R.fri&&R.fri.includes('蝴蝶机最轻重量 15 次')&&R.fri.includes('站立拉伸'))
        ok('T24 周五：上肢拉力量含蝴蝶机热身 + 站立拉伸');
      else bad('T24 周五动作缺失', R.fri);
      if(R.sat&&R.sat.includes('四选一')&&R.sat.includes('尊巴')&&R.sat.includes('只做保底'))
        ok('T24 周六：四选一说明（含保底）');
      else bad('T24 周六四选一文案缺失', R.sat);
      if(R.wed&&R.wed.includes('课表空 → 改做周一那套下肢 4 个动作'))
        ok('T24 周三：没课改下肢备选');
      else bad('T24 周三备原文案缺失', R.wed);
      if(R.dailyCore) ok('T24 每天必做：腹压 9 分 + 盆底 5 分（7 天均含）');
      else bad('T24 腹压/盆底每日必做缺失');
      if(R.dailyStretch) ok('T24 站立拉伸 10 分钟每天都有');
      else bad('T24 站立拉伸非每天都有');
      if(R.metOk) ok('T24 所有动作 met>0 且 min 为正整数');
      else bad('T24 存在非法 met/min');
      if(R.ruleCounts==='8/6/5') ok('T24 规则三组数量：通用8 + 每天6 + 每周5');
      else bad('T24 规则数量错误', R.ruleCounts);
      if(R.ruleHtml&&R.ruleHtml.includes('<details')&&R.ruleHtml.includes('训练原则')&&R.ruleHtml.includes('腕带必备')&&R.ruleHtml.includes('漏尿'))
        ok('T24 折叠区含训练原则/通用规则/每周核对，默认收起');
      else bad('T24 折叠区内容缺失');
      if(R.planHtml==='') ok('T24 训练计划卡已删除');
      else bad('T24 训练计划卡仍存在');
      if(R.done&&R.undo&&R.skip) ok('T24 打卡/撤销/跳过函数行为不变');
      else bad('T24 打卡函数行为异常', JSON.stringify({done:R.done,undo:R.undo,skip:R.skip}));

      // ===== T25：运动库补 5 个新动作（v2026-11-26b） =====
      if(R.newMet && R.newMet.split('|').every(x=>x.endsWith('✓')))
        ok('T25 五个新动作入库且 MET 正确：'+R.newMet);
      else bad('T25 新动作缺失或 MET 错误', R.newMet);
      if(R.noDup) ok('T25 新动作无重名（各出现一次）');
      else bad('T25 新动作存在重名');
      if(R.fuzzy) ok('T25 五个动作均可被模糊匹配命中');
      else bad('T25 模糊匹配未命中全部新动作');
      if(R.kcalOk) ok('T25 新动作 MET 可用于 exKcal 算出正消耗');
      else bad('T25 exKcal 计算异常');
      if(R.noCombo) ok('T25 未误补「动态热身」组合串');
      else bad('T25 误把组合动作补进运动库');
    }
  }

  // ===== T34：运动打卡 + 补记 + 合并口径（v2026-12-26a）=====
  if(ctx.__EXERR) bad('运动打卡校验脚本异常', ctx.__EXERR);
  const E=ctx.__EX||{};
  {
    const rawEx=fs.readFileSync(htmlPath,'utf8');
    if(rawEx.includes('function setTrainDoneOn') && rawEx.includes('function openExMakeup')
       && rawEx.includes('function batchExDone') && rawEx.includes('🗓️ 补记运动打卡')
       && rawEx.includes('🏃 训练打卡（标记今日有运动）')
       && rawEx.includes('绿=当天有运动（含居家锻炼与历史训练打卡）'))
      ok('T34 运动卡片打卡/补记入口与周视图合并图例齐备');
    else bad('T34 运动卡片入口或周视图图例缺失');
  }
  if(E.on && E.ts && E.keepDiet && E.keepMeals && E.off) ok('T34 今日打卡/撤销写 trainDone 与 ts，不动饮食模式/运动/饮食明细');
  else bad('T34 今日打卡口径异常', JSON.stringify(E));
  if(E.setYd && E.futureReject && E.unsetYd) ok('T34 指定日期补记/撤销与未来日期拒绝');
  else bad('T34 指定日期补记异常', JSON.stringify(E));
  if(E.batchN===1 && E.batchA && E.batchBkeep && E.batchFuture && E.batchAllDone && E.batchReverse && E.batchNoDate)
    ok('T34 批量补只补未打卡，校验未来/颠倒/缺日期/全已打');
  else bad('T34 批量补异常', JSON.stringify(E));
  if(E.weekOn && E.legacy && E.merge) ok('T34 合并口径：周视图点亮、老记录无字段按未打卡、LWW 同步');
  else bad('T34 合并口径异常', JSON.stringify(E));
  if(E.csvHasOn && E.csvHasA) ok('T34 CSV 含「有运动/训练打卡」列且仅打卡无明细日可导出');
  else bad('T34 CSV 导出异常', JSON.stringify({header:E.csvHeader,hasA:E.csvHasA}));

  // ===== 面试过期口径修复判定（v2026-12-16a）=====
  if(ctx.__IVERR) bad('面试过期口径校验脚本异常', ctx.__IVERR);
  const IV=ctx.__IV||{};
  if(IV.err) bad('面试过期口径内部执行异常', IV.err);
  else{
    if(IV.stale==='overdue') ok('T27 ivState：过期未处理 → overdue'); else bad('T27 过期状态判定错误', IV.stale);
    if(IV.today==='today') ok('T27 ivState：当天 → today'); else bad('T27 当天状态判定错误', IV.today);
    if(IV.future==='upcoming') ok('T27 ivState：未来 → upcoming'); else bad('T27 未来状态判定错误', IV.future);
    if(IV.done==='done'&&IV.cancelled==='cancelled') ok('T27 ivState：终态优先于日期（done/cancelled 不被日期改写）'); else bad('T27 终态优先失效', IV.done+'/'+IV.cancelled);
    if(IV.noDate==='upcoming') ok('T27 ivState：空日期按 upcoming，不误判过期'); else bad('T27 空日期判定错误', IV.noDate);
    if(IV.badgeOverdue&&IV.badgeOverdue.indexOf('已过期 · 待确认')>=0) ok('T27 过期徽章显示「已过期 · 待确认」（不再误显示待面试）'); else bad('T27 过期徽章文案错误', IV.badgeOverdue);
    if(IV.badgeToday&&IV.badgeToday.indexOf('今日面试')>=0) ok('T27 今日徽章文案不回归'); else bad('T27 今日徽章错误', IV.badgeToday);
    if(IV.badgeFuture&&IV.badgeFuture.indexOf('待面试')>=0&&IV.badgeFuture.indexOf('已过期')<0) ok('T27 未来徽章仍为待面试（不回归）'); else bad('T27 未来徽章错误', IV.badgeFuture);
    if(IV.cardStale&&IV.cardStale.indexOf('ivMarkDone(')>=0) ok('T27 过期卡片含「标记完成」按钮（按钮恢复）'); else bad('T27 过期卡片缺标记完成按钮');
    if(IV.cardStale&&IV.cardStale.indexOf('ivCancel(')<0&&IV.cardStale.indexOf('ivDelete(')>=0) ok('T27 过期卡片保持 3 按钮：编辑/标记完成/删除（去掉取消）'); else bad('T27 过期卡片按钮组合不符（应为编辑/标记完成/删除）');
    if(IV.cardStale&&IV.cardStale.indexOf('已过期 · 待确认')>=0) ok('T27 过期卡片徽章与状态一致'); else bad('T27 过期卡片徽章不一致');
    if(IV.className&&IV.className.indexOf('overdue')>=0&&IV.className.indexOf('upcoming')<0) ok('T27 过期卡片 class 用 overdue（不再 upcoming）'); else bad('T27 过期卡片 class 错误', IV.className);
    if(IV.cardFuture&&IV.cardFuture.indexOf('ivCancel(')>=0&&IV.cardFuture.indexOf('ivMarkDone(')>=0) ok('T27 未来卡片按钮不回归（编辑/标记完成/取消）'); else bad('T27 未来卡片按钮回归');
    if(IV.marked) ok('T27 过期记录点标记完成后 status=done 且 ts 刷新'); else bad('T27 标记完成落库异常');
  }

  // ===== 生病记录模块判定（v2026-12-16a）=====
  if(ctx.__SKERR) bad('生病记录模块校验脚本异常', ctx.__SKERR);
  const K=ctx.__SK||{};
  if(K.err) bad('生病记录模块内部执行异常', K.err);
  else{
    if(K.defaultEmpty) ok('T28 生病记录：默认态 sickRecords 为空数组'); else bad('T28 默认态 sickRecords 异常');
    if(K.levels==='轻,中,重') ok('T28 程度三档：轻/中/重'); else bad('T28 程度档位错误', K.levels);
    if(K.days===4&&K.daysOne===1) ok('T28 持续天数含首尾（12-10~12-13=4天，单日=1天）'); else bad('T28 持续天数计算错误', K.days+'/'+K.daysOne);
    if(K.daysOngoing===0&&K.daysBad===0) ok('T28 进行中/日期倒置均按 0 防呆'); else bad('T28 持续天数防呆失效', K.daysOngoing+'/'+K.daysBad);
    if(K.stats&&K.stats.total===3&&K.stats.month===2&&K.stats.ongoing===1&&K.stats.avgDays===1.5) ok('T28 sickStats：总量3/本月2/未痊愈1/平均1.5天'); else bad('T28 sickStats 统计错误', JSON.stringify(K.stats));
    if(K.sorted==='a,b,c') ok('T28 排序按日期倒序、同日 ts 大者优先'); else bad('T28 排序错误', K.sorted);
    if(K.emptyRender) ok('T28 空态文案「希望这一页一直空着」'); else bad('T28 空态文案缺失');
    if(K.xss) ok('T28 症状/备注 XSS 转义（img/b 标签不执行）'); else bad('T28 XSS 转义失效');
    if(K.mergeIds==='m1,m2'&&K.mergeWinner==='远端新') ok('T28 跨端合并：按 id 并集 + ts LWW（新 ts 覆盖旧）'); else bad('T28 合并口径错误', K.mergeIds+'/'+K.mergeWinner);
    if(K.saved) ok('T28 saveSick：新增写入 name/id/ts 成功'); else bad('T28 saveSick 新增异常');
    if(K.rejectFuture&&K.rejectBadEnd) ok('T28 saveSick 拒绝未来日期与痊愈日早于生病日'); else bad('T28 日期校验失效', K.rejectFuture+'/'+K.rejectBadEnd);
  }
})();

// ===== P1：CSP / 公共代理 / 错误边界 / bump 清单 =====
(function p1Checks(){
  const htmlRaw = fs.readFileSync(htmlPath, 'utf8');
  const cspM = htmlRaw.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  if(!cspM) bad('P1 缺少 CSP meta');
  else{
    const c = cspM[1];
    ok('存在：CSP meta（最小可用策略）');
    if(/connect-src[^;]*api\.github\.com/.test(c) && /gist\.githubusercontent\.com/.test(c)) ok('CSP connect-src 覆盖 Gist 实际下载域');
    else bad('CSP 白名单缺少 gist.githubusercontent.com（会拦断云端同步）');
    if(/frame-ancestors|report-uri|report-to/.test(c)) bad('CSP 含 meta 无效指令');
    else ok('CSP 不含 meta 无效指令');
    if(/script-src[^;]*'unsafe-inline'/.test(c)) ok('CSP 保留 unsafe-inline（内联事件依赖，收紧列下一期）');
    else bad('CSP 误删 unsafe-inline（内联事件会全部失效）');
  }
  if(/allorigins|corsproxy|fetchViaProxy|tryFetchHuxiu|tryFetchIdictation|parseHuxiu|parseGeneric|parseRss/.test(htmlRaw)) bad('仍残留公共代理抓取代码/域名');
  else ok('Q5 公共代理与自动抓取已彻底移除');
  if(/自动抓取已停用/.test(htmlRaw)) ok('新闻页改为外链跳转提示'); else bad('缺新闻页停用提示');
  for(const [t,d] of [['__WB_BOOT_OK','启动标志'],['__wbFatal','全局错误横幅'],
    ['__wbModuleFail','模块兜底卡片'],['__wbRenderInner','render 包装'],['__wbRenderModuleInner','renderModule 包装'],
    ['workbench-emergency-','兜底导出文件名'],['window.onerror','全局错误捕获']]){
    if(htmlRaw.includes(t)) ok('存在：'+d); else bad('缺失：'+d);
  }
  if(!fs.existsSync(path.join(root,'bump.cjs'))) bad('缺失：bump.cjs 发布脚本');
  else ok('存在：bump.cjs 发布脚本');
  const swTxt = fs.readFileSync(swPath,'utf8');
  const fm = swTxt.match(/const FILES\s*=\s*\[([^\]]*)\]/);
  const listed = fm ? fm[1].split(',').map(s=>s.trim().replace(/^['"]|['"]$/g,'')).filter(Boolean) : [];
  const need = fs.readdirSync(root).filter(f=>{
    if(!fs.statSync(path.join(root,f)).isFile()) return false;
    return f==='index.html'||f==='data-notes.js'||f==='manifest.webmanifest'||/^icon.*\.(png|svg)$/.test(f)||/\.html$/.test(f);
  });
  const miss = need.filter(f=>!listed.includes(f));
  if(miss.length) bad('sw.js FILES 缺静态文件：'+miss.join(', '));
  else ok('sw.js FILES 含全部运行时静态文件（'+listed.length+' 项）');

  // 行为级：真正执行 head 内联错误边界脚本，验证横幅能挂载、导出入口存在
  const vm = require('vm');
  const blocks = htmlRaw.match(/<script>([\s\S]*?)<\/script>/g)||[];
  const headJs = blocks.length>1 ? blocks[0].replace(/^<script>/,'').replace(/<\/script>$/,'') : '';
  if(!headJs){ bad('未抽取到 head 错误边界脚本'); return; }
  let appended=0, lastBlob=null;
  const created=[];
  const mk = () => new Proxy({style:{},children:[],textContent:'',id:'',innerHTML:''},{
    get(t,k){
      if(k==='appendChild') return c=>{ t.children.push(c); appended++; };
      if(k==='remove') return ()=>{};
      if(k==='setAttribute') return (a,v)=>{ t[a]=v; };
      if(k==='getAttribute') return ()=>null;
      if(k==='addEventListener') return ()=>{};
      return k in t ? t[k] : ()=>undefined;
    },
    set(t,k,v){ t[k]=v; return true; }
  });
  const body=mk();
  const doc={createElement:()=>{ const e=mk(); created.push(e); return e; }, body:body, documentElement:mk(),
    getElementById:()=>mk(), querySelector:()=>mk(), querySelectorAll:()=>[],
    addEventListener(){}, removeEventListener(){}};
  const win={document:doc, console:{log(){},warn(){},error(){}},
    addEventListener(){}, removeEventListener(){}, location:{reload(){}},
    localStorage:{getItem:()=>JSON.stringify({settings:{gistToken:'HEAD_PAT_X',gistId:'HEAD_GIST_X',encPass:'HEAD_PASS_X'},notes:[{title:'head-keep'}]})},
    setTimeout:()=>0, Blob:function(parts){ lastBlob=String((parts&&parts[0])||''); },
    URL:{createObjectURL:()=> 'blob:x'}, alert(){}};
  win.window=win; win.self=win; win.globalThis=win;
  const ctx2=vm.createContext(win);
  try{
    vm.runInContext(headJs,ctx2,{filename:'head-boot.js',timeout:5000});
    if(typeof win.__wbFatal!=='function') bad('head 脚本未注册 __wbFatal');
    else ok('head 错误边界脚本可执行（__wbFatal 已注册）');
    if(win.__WB_BOOT_OK===false) ok('启动标志初始为 false（主脚本挂掉可检出）');
    else bad('启动标志初始值错误');
    if(typeof win.onerror==='function') ok('window.onerror 已注册'); else bad('window.onerror 未注册');
    win.__wbFatal('模拟启动失败');
    if(appended>0 && body.style && body.style.paddingTop==='96px') ok('错误横幅可渲染且不遮挡内容（body 让位）');
    else bad('错误横幅未能挂载', 'appended='+appended+' pad='+JSON.stringify(body.style));
    if(/workbench-emergency-/.test(headJs)) ok('兜底导出读 localStorage，不依赖主脚本');
    else bad('兜底导出缺失');
    // P1：真正点一次「💾 导出本地数据」，捕获 Blob 内容验零凭证
    const exp=created.find(e=>e && e.textContent==='💾 导出本地数据');
    if(!exp || typeof exp.onclick!=='function') bad('P1 兜底导出按钮未生成 / 未绑定');
    else{
      try{ exp.onclick(); }catch(_ce){ bad('P1 兜底导出点击异常', _ce.message); }
      if(lastBlob==null) bad('P1 兜底导出未产生 Blob');
      else if(/HEAD_PAT_X|HEAD_GIST_X|HEAD_PASS_X/.test(lastBlob)) bad('P1 兜底导出仍含完整凭证');
      else if(!/head-keep/.test(lastBlob)) bad('P1 兜底导出误删业务数据');
      else ok('P1 兜底紧急导出零凭证（业务数据保留）');
    }
  }catch(e){ bad('head 错误边界脚本运行时异常', e.message); }
})();

// ===== 首页精简静态锁（v2026-11-12c）：旧复盘/历史视图零残留，新视图与下钻入口齐全 =====
(function homeStaticChecks(){
  const stale=['historyByDate','historyByDateHtml','monthlyReviewHtml','weeklyReviewHtml','monthlyOpen',
    '查看月度复盘','阅读本周复盘','📅 月度复盘（近','还没有历史记录，从今天的打卡开始吧'];
  const hit=stale.filter(t=>htmlJs.includes(t));
  if(!hit.length) ok('T16 旧周/月复盘 / 首页历史回顾 / 折叠状态零残留');
  else bad('T16 仍有旧代码残留', hit.join(', '));
  for(const [t,d] of [['function homeReviewHtml','首页数据速览'],['function checkRate','统一打卡率口径'],
    ['function manaHistoryHtml','体重页历史明细'],['function recentCheckinsHtml','模块页打卡日期'],
    ['近 30 天整体打卡率','每月统计新增指标'],['⚖️ 体重明细','体重下钻入口'],['📅 每月统计','月度下钻入口']]){
    if(htmlJs.includes(t)) ok('存在：'+d); else bad('缺失：'+d);
  }
  const hb=htmlJs.match(/function renderHome\(\)\{[\s\S]*?\n\}/);
  if(hb && /homeReviewHtml\(\)/.test(hb[0]) && /kcalDriftHtml\(\)/.test(hb[0])
     && !/weightEnergyCardHtml\(\)/.test(hb[0]) && !/const hist|\$\{hist\}|historyByDateHtml/.test(hb[0])) ok('renderHome 只挂数据速览与条件提醒，不再挂体重综合卡 / 历史列表');
  else bad('renderHome 仍含已移除的视图调用');
})();

// ===== 体重页 P2 静态锁（v2026-11-12d）：删卡/删导入零残留，保留项与设置项齐全 =====
(function p2StaticChecks(){
  const stale=['weightWeekRows','periodLoss','manaMotivation','openAntafuImport','doAntafuImport',
    'importAntafu','导入蚂蚁阿福','体重周环比','不作趋势依据','最新单日'];
  const hit=stale.filter(t=>htmlJs.includes(t));
  if(!hit.length) ok('T3/AC3 周均体重 / 减重卡 / 阿福导入 / 单日噪声文案零残留');
  else bad('T3 仍有旧代码残留', hit.join(', '));
  for(const [t,d] of [['function manaTrendSeries','统一取数'],['function bodyFatSeries','体脂序列'],
    ['function setManaTrend','趋势切换'],['🎯 体脂率','月报体脂卡'],['setGoalBodyFat','目标体脂设置项'],
    ['bodyFat:null','默认 goal 体脂字段'],['bodyFat: document.getElementById','closeSettings 重建 goal 含体脂'],
    ['function weekGridHtml','训练打卡周视图'],['function manaHistoryHtml','历史明细'],
    ['function kcalWeeksHtml','8 周摄入'],['function weightEnergyCardHtml','体重能量卡'],
    ['btnImport','设置页备份导入'],['btnExportCsv','CSV 导出']]){
    if(htmlJs.includes(t)) ok('存在：'+d); else bad('缺失：'+d);
  }
  const mb=htmlJs.match(/function renderMana\(\)\{[\s\S]*?\n\}/);
  if(mb && /weightEnergyCardHtml\(\)/.test(mb[0]) && /kcalWeeksHtml\(\)/.test(mb[0])
     && /\$\{trendHtml\}/.test(mb[0]) && /\$\{hist\}/.test(mb[0])) ok('T4 体重页仍挂能量卡 / 8 周折线 / 趋势分析 / 历史明细');
  else bad('T4 体重页保留视图被误删');
})();

// ===== P1 快赢批静态锁（v2026-11-13）：Q10 格式化 + 4 条副本脱敏 + 设置页零改动 =====
(function p1StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  const lines=(dataNotesJs||'').split(/\r?\n/).length;
  let notesOk=false, notesLen=0;
  try{
    const m=(dataNotesJs||'').match(/const BUILTIN_NOTES = (\[[\s\S]*\]);/);
    const arr=JSON.parse(m[1]); notesLen=arr.length;
    notesOk=arr.length===10 && arr.every(n=>n&&n.title&&n.content) && arr.filter(n=>n.v).length>=4;
  }catch(e){}
  if(lines>100 && /^const BUILTIN_NOTES = \[/.test((dataNotesJs||'').split(/\r?\n/)[1]||'') && notesOk)
    ok('Q10 data-notes.js 已格式化为 '+lines+' 行，10 篇笔记语义完整');
  else bad('Q10 格式化或笔记数据异常', 'lines='+lines+' notes='+notesLen);
  const exits=[
    [/delete obj\.settings\.gistToken; delete obj\.settings\.gistId; delete obj\.settings\.encPass;/,'head 兜底导出内联脱敏'],
    [/purgeSecrets\(JSON\.parse\(JSON\.stringify\(snap\.state\|\|\{\}\)\), true\)/,'旧快照下载二次脱敏'],
    [/if\(full\) delete clone\.settings\.gistId;/,'purgeSecrets full 模式剔除 Gist ID'],
    [/qi_wb_prebak_cleaned/,'旧 preoverwrite 明文副本一次性清理'],
  ];
  for(const [re,d] of exits){ if(re.test(rawHtml)) ok('P1 '+d); else bad('P1 缺失：'+d); }
  const fullCnt=(rawHtml.match(/purgeSecrets\(JSON\.parse\(JSON\.stringify\(state\)\), ?true\)/g)||[]).length;
  if(fullCnt>=2) ok('P1 回滚备份 + 快照落盘两条出口均全量脱敏（'+fullCnt+' 处）');
  else bad('P1 回滚备份 / 快照落盘脱敏不足 2 处', String(fullCnt));
  if(/if\(stripSecrets\) purgeSecrets\(safe\);/.test(rawHtml)) ok('P1 正式备份走默认脱敏（保留 Gist ID，导入免重填）');
  else bad('P1 正式备份脱敏调用异常');
  for(const [t,d] of [["document.getElementById('setToken').value=state.settings.gistToken||''",'设置页仍回填完整值'],
    ["s.gistToken=document.getElementById('setToken').value.trim()",'closeSettings 保存语义不变'],
    ['setToken:v=>state.settings.gistToken=v.trim()','实时保存语义不变']]){
    if(rawHtml.includes(t)) ok('P1 操作方式不变：'+d); else bad('P1 设置页被改动：'+d);
  }
})();

// ===== P2 静态锁：凭证拆键 + 云端载荷零变化 =====
(function p2CredsStatic(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [["const CREDS_KEY = 'qi_wb_creds'",'凭证独立键'],
    ['function persistSafe','统一落盘脱敏'],['function migrateCreds','一次性静默迁移'],
    ['readCredsInto(s.settings)','load 合并凭证回内存镜像'],
    ['if(!writeCreds()) throw new Error','独立键写失败时不写脱敏主存'],
    ['delete clone.settings;','云端载荷仍剔除 settings']]){
    if(rawHtml.includes(t)) ok('P2 '+d); else bad('P2 缺失：'+d);
  }
  if(!/localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(state\)\)/.test(rawHtml))
    ok('P2 主存写入点已全部走 persistSafe（无裸 state 落盘）');
  else bad('P2 仍有裸 state 写入主存');
})();

// ===== P4 静态锁：凭证持久化加固（写空保护 / 密文冗余 / 启动自愈 / 持久化授权 / 安全不回退） =====
(function p4CredsStatic(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ["const CREDS_STORE = 'creds'",'IndexedDB 密文冗余 store'],
    ["const DEVICE_KEY = 'qi_wb_dk'",'独立设备密钥（与凭证分开存）'],
    ['indexedDB.open(HIST_DB, 2)','历史库平滑升级到 v2，不动 snapshots'],
    ['function restoreCredsOnBoot','启动自愈恢复链'],
    ['function getDeviceKey','设备密钥生成/读取'],
    ['function queueCredsMirror','冗余写入异步、失败静默不阻塞'],
    ['navigator.storage.persist()','申请持久化存储授权'],
    ['<p id="credStoreStatus"','设置页凭证状态行'],
    ['function renderCredStatus','状态文案渲染'],
    ['const APP_VERSION = \'2026-12-30e\'','版本号已递增']
  ]){
    if(rawHtml.includes(t)) ok('P4 '+d); else bad('P4 缺失：'+d);
  }
  if(cacheMatch && cacheMatch[1]==='qi-workbench-v141') ok('P4 SW 缓存名已随部署递增：v141');
  else bad('P4 SW 缓存名未递增：'+(cacheMatch&&cacheMatch[1]));
  if(/const blob=await encryptText\(JSON\.stringify\(c\),k\)/.test(rawHtml))
    ok('P4 冗余副本走 AES-GCM 密文（ENC2），不含明文凭证');
  else bad('P4 冗余副本未加密，明文落盘');
  if(/if\(empty&&prev&&\(prev\.gistToken\|\|prev\.gistId\|\|prev\.encPass\)\)/.test(rawHtml))
    ok('P4 写空保护：已有凭证的独立键不被全空覆盖');
  else bad('P4 写空保护缺失');
  if(/writeCreds\(\);\s*\/\/ 写回独立键；不写主存/.test(rawHtml))
    ok('P4 自愈恢复只写独立键，主存保持脱敏');
  else bad('P4 自愈恢复可能把凭证写回主存');
  // 冗余副本绝不进入导出 / 云端载荷
  const encBody=rawHtml.match(/async function encodeState\([\s\S]*?\n\}/);
  const bakBody=rawHtml.match(/function serializeBackup\([\s\S]*?\n\}/);
  if(encBody&&bakBody&&!/CREDS_STORE|readCredsMirror|CREDS_KEY/.test(encBody[0]+bakBody[0]))
    ok('P4 云端载荷与导出备份均不读取凭证副本');
  else bad('P4 凭证副本可能进入导出/云端链路');
  // 精简口径（二次确认）：首页训练计划达成 + CSV 三选一列零残留
  if(!rawHtml.includes('训练计划达成')) ok('AC 首页「训练计划达成」已删除');
  else bad('AC 首页「训练计划达成」仍有残留');
  if(!rawHtml.includes("'三选一'")) ok('AC CSV 导出「三选一」列已删除');
  else bad('AC CSV 导出「三选一」列仍有残留');
  // 三次确认：CSV「晚餐正经饭与放纵餐」整项 + 首页待办训练提示文案零残留
  if(!rawHtml.includes('mana-dinner') && !rawHtml.includes('晚餐正经饭与放纵餐'))
    ok('AC CSV 下拉项「晚餐正经饭与放纵餐」及导出分支已整项删除');
  else bad('AC CSV 晚餐导出项仍有残留');
  const clBody=rawHtml.match(/function todayChecklistItems\(\)\{[\s\S]*?\n\}/);
  if(clBody && !/trainText|下班后训练|今日休息日|今日不训练/.test(clBody[0]) && !/trainDone/.test(clBody[0]))
    ok('AC 首页待办清单已移除训练提示项（进度分母同步减 1）');
  else bad('AC 首页待办清单仍含训练提示');
  // 五次确认：主卡保留额度 + 放纵原因空 + 补记历史，三态/建议删除；补记弹层仅留放纵餐与原因
  const dbBody=rawHtml.match(/function dinnerBlockHtml\(\)\{[\s\S]*?\n\}/);
  if(dbBody && /freeMealHtml\(\)/.test(dbBody[0]) && /openDinnerMakeup\(\)/.test(dbBody[0])
     && /id="nightNote"/.test(dbBody[0]) && /放纵原因/.test(dbBody[0])
     && !/setDinnerOk|DINNER_NIGHT_TYPES|防今晚爆食|今天为什么没做到/.test(dbBody[0]))
    ok('AC 主卡保留本周额度/放纵原因空/补记历史，三态与建议已删');
  else bad('AC 主卡精简口径不符');
  const mkBody=rawHtml.match(/function openDinnerMakeup\(\)\{[\s\S]*?\n\}/);
  if(mkBody && mkBody[0].includes('🍬 记为放纵餐') && mkBody[0].includes('没做到原因')
     && !/setDinnerMakeup|区间批量补|dmStart|dmEnd|✓ 有正经饭|✗ 没做到/.test(mkBody[0]))
    ok('AC 补记弹层仅保留「记为放纵餐」与「没做到原因」');
  else bad('AC 补记弹层仍有遗留三态或批量补 ✓');
  if(rawHtml.includes('function toggleMakeupFreeMeal') && /sh\.dataset\.dmFreeMeal==='1'/.test(rawHtml))
    ok('AC 补记弹层放纵餐开关可用');
  else bad('AC 补记历史未支持放纵餐');
  if(rawHtml.includes('value="mana-freeMeal"') && rawHtml.includes("mod === 'mana-freeMeal'"))
    ok('AC CSV 下拉与导出分支已新增放纵额度存档');
  else bad('AC 放纵额度 CSV 缺失');
  // P2 安全基线不回退
  for(const [t,d] of [['delete clone.settings;','云端载荷剔除 settings'],
    ["if(!writeCreds()) throw new Error",'独立键写失败时不写脱敏主存'],
    ['if(stripSecrets) purgeSecrets(safe);','正式备份脱敏'],
    ['purgeSecrets(JSON.parse(JSON.stringify(state)), true)','历史快照脱敏']]){
    if(rawHtml.includes(t)) ok('P4 安全基线不回退：'+d); else bad('P4 安全基线被破坏：'+d);
  }
})();

// ===== P3 静态锁：4 处新形态 / 旧形态零残留 / CSP 一行 / Q8 未动 =====
(function p3StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  const cspM=rawHtml.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  const c=cspM?cspM[1]:'';
  if(/form-action\s+'none'/.test(c)) ok("P3 CSP 已补 form-action 'none'（禁止表单外发）");
  else bad("P3 CSP 缺 form-action 'none'");
  if(/script-src[^;]*'unsafe-inline'/.test(c) && /style-src[^;]*'unsafe-inline'/.test(c))
    ok('P3 CSP script-src / style-src 仍保留 unsafe-inline（本期不收紧，不会白屏）');
  else bad('P3 CSP 误删 unsafe-inline（内联事件/样式会失效）');
  const newForms=[
    'onclick="takeawayPick(this.dataset.kind,this.dataset.t)"',
    'onclick="setOutTag(this.dataset.t)"',
    'onclick="fillExercise(this.dataset.n)"',
    'onclick="fillFood(this.dataset.meal,this.dataset.n)"'
  ];
  for(const t of newForms){ if(rawHtml.includes(t)) ok('P3 存在新形态：'+t); else bad('P3 缺失新形态：'+t); }
  const oldForms=[
    "takeawayPick('${kind}','${escapeAttr(t)}')",
    "setOutTag('${escapeAttr(t)}')",
    "fillExercise('${escapeAttr(e.n)}')",
    "fillFood('${meal}','${escapeAttr(f.n)}')"
  ];
  const stale=oldForms.filter(t=>rawHtml.includes(t));
  if(!stale.length) ok('P3 四处旧的字符串拼接形态零残留');
  else bad('P3 仍有旧的 onclick 拼接', stale.join(' | '));
  if(rawHtml.includes('data-t="') && rawHtml.includes('data-n="') && rawHtml.includes('data-meal="'))
    ok('P3 data-* 属性齐备（kind / t / n / meal）');
  else bad('P3 data-* 属性缺失');
  if(htmlJs.includes('function escapeAttr(s)')) ok('P3 escapeAttr 保留，其余 122 处内联事件不受影响');
  else bad('P3 escapeAttr 被误删');
  if(/style="flex:none"/.test(rawHtml)) ok('Q8 取消：内联 style 一字未动，未新增一次性 CSS 类');
  else bad('Q8 范围被误改：内联 style 被清理');
})();

// ===== T35 静态锁（v2026-12-30a）=====
(function t35StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ['id="sleepHourInput"','今日身体指标新增睡眠小时输入'],
    ['id="sleepMinInput"','今日身体指标新增睡眠分钟输入'],
    ['id="sleepTimeInput"','今日身体指标新增入睡时间输入'],
    ['function calcMonthlyExtra(ym)','每月扩展统计函数'],
    ['function weightMonthSeries(ym)','体重月度序列函数'],
    ['🏃 运动与作息','运动与作息统计卡'],
    ['🍽️ 饮食摄入','饮食摄入统计卡'],
    ['let qty=parseQty(rest);','matchFood 份数仅从 rest 解析'],
    ["'睡眠时长', '入睡时间'",'mana-weight CSV 追加睡眠两列']
  ]){
    if(rawHtml.includes(t)) ok('T35 静态：'+d); else bad('T35 静态缺失：'+d);
  }
})();

// ===== R7 静态锁（v2026-12-30b）=====
(function r7StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ['function booksFinishedBeforeMonth(ym)','月报已读完书目过滤函数'],
    ['const hiddenBookN = mp.hiddenBookN||0;','各书目明细与汇总同口径并保留隐藏数量'],
    ['已隐藏 ${hiddenBookN} 本在所选月份之前读完的书目','隐藏数量提示文案']
  ]){
    if(rawHtml.includes(t)) ok('R7 静态：'+d); else bad('R7 静态缺失：'+d);
  }
})();

// ===== O1/O2/O3 静态锁（v2026-12-30c）=====
(function o1o3StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ['function syncBookFinish(b,i)','统一完读判定函数'],
    ['if(syncBookFinish(b,i) && !was) finishedNow.push(bookKey(b,i));','每日打卡补完读判定'],
    ['const done=new Set(booksFinishedBeforeMonth(ym));','月报汇总按已读完过滤'],
    ['📚 本次读完《','完读并入打卡庆祝弹窗']
  ]){
    if(rawHtml.includes(t)) ok('O1/O3 静态：'+d); else bad('O1/O3 静态缺失：'+d);
  }
})();

// ===== O4 静态锁（v2026-12-30d）=====
(function o4StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ['function sleepWeeksHtml(weeks)','睡眠时长周视图函数'],
    ['${sleepWeeksHtml(4)}','体重页挂载睡眠时长周视图'],
    ['.wcell.sl-low{background:var(--warn);}','睡眠档位配色 CSS']
  ]){
    if(rawHtml.includes(t)) ok('O4 静态：'+d); else bad('O4 静态缺失：'+d);
  }
})();

// ===== O5 静态锁（v2026-12-30e）=====
(function o5StaticChecks(){
  const rawHtml=fs.readFileSync(htmlPath,'utf8');
  for(const [t,d] of [
    ['function sleepMinOf(r)','睡眠分钟读取与旧字段兼容函数'],
    ['function fmtSleep(min)','睡眠 XhY分钟 格式化函数'],
    ['.sleep-hm{display:flex;align-items:center;gap:4px;}','时分复合格 CSS'],
    ['sleepAvgMin:','月报睡眠平均走分钟均值'],
    ['t.sleepMin=sleepM; delete t.sleepDur;','saveBody 写分钟并清旧小时字段']
  ]){
    if(rawHtml.includes(t)) ok('O5 静态：'+d); else bad('O5 静态缺失：'+d);
  }
})();

console.log('\n冒烟测试结果：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
