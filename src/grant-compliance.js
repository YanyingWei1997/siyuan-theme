/* Research Grant Compliance, Voucher Checklists & Full-Lifecycle Archive System (科研经费材料保障体系) */

import { todayISO } from "./utils/date.js";
import { formatMoney } from "./utils/format.js";

function gcUid(prefix = "gc") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* 1. Map arbitrary Chinese budget category name -> standard compliance archetype */
export function inferGrantCategoryType(categoryName = "") {
  const s = String(categoryName || "").toLowerCase();
  if (/差旅|调研|交通|出差|住宿/.test(s)) return "travel";
  if (/出版|版面|审稿|文献传播|知识产权|专利|论文|翻译|润色/.test(s)) return "publish";
  if (/资料|数据|图书|教材|问卷|测试|化验|计算/.test(s)) return "data";
  if (/劳务|助研|咨询|专家|评审/.test(s)) return "labor";
  if (/会议|会务|学术交流|研讨/.test(s)) return "conference";
  if (/设备|仪器|软件|硬件|算力|服务器/.test(s)) return "equipment";
  return "other";
}

/* 2. Standardized Required Voucher Checklists per Expense Category */
export const EXPENSE_MATERIAL_TEMPLATES = {
  travel: {
    label: "差旅调研费",
    standardHint: "须附出差审批单、交通与住宿发票、公务卡记录及会议/调研证明；注意城市住宿与交通等级上限。",
    items: [
      { key: "approval", name: "出差审批单 / 调研审批表", required: true, hint: "出发前经学院/部门负责人审批签字" },
      { key: "transport", name: "往返交通票据（高铁/机票行程单+电子发票）", required: true, hint: "须为二等座/经济舱等合规席别" },
      { key: "hotel", name: "住宿费电子发票与酒店水单明细", required: true, hint: "须符合出差地住宿日标准上限" },
      { key: "payment", name: "公务卡刷卡记录 / 电子支付凭证", required: true, hint: "保留刷卡 POS 单或手机银行消费截图" },
      { key: "evidence", name: "会议通知 / 调研邀请函 / 访谈记录", required: true, hint: "证明与本科研课题直接相关" },
      { key: "extra", name: "特殊说明（超标/无住宿/非公务卡说明）", required: false, hint: "如有异常情况须提前签批说明" },
    ],
  },
  data: {
    label: "资料与数据费",
    standardHint: "发票须开具学校抬头与税号并附明细清单；图书/数据集达入库标准须附验收或领用单。",
    items: [
      { key: "invoice", name: "增值税电子发票（含商品/数据明细）", required: true, hint: "抬头为学校全称与纳税人识别号" },
      { key: "order", name: "订单明细 / 购物清单 / 数据授权协议", required: true, hint: "与发票金额、品名完全一致" },
      { key: "payment", name: "公务卡 / 对公转账支付凭证", required: true, hint: "银行回单或公务卡交易记录" },
      { key: "acceptance", name: "资料/图书/数据集入库验收或领用单", required: true, hint: "经办人与验收人双签" },
      { key: "contract", name: "采购合同 / 三方比价单（单笔≥1万元）", required: false, hint: "大额数据库采购必附" },
    ],
  },
  publish: {
    label: "出版 / 版面 / 审稿费",
    standardHint: "发表论文须明确标注本课题编号；须附期刊录用通知、发票与对公/公务卡转账凭证。",
    items: [
      { key: "notice", name: "期刊录用通知书 / 版面收费通知函", required: true, hint: "含文章题目、收款账号与金额" },
      { key: "invoice", name: "版面费 / 审稿费增值税发票", required: true, hint: "核对学校抬头与税号" },
      { key: "payment", name: "对公转账回单 / 公务卡支付凭证", required: true, hint: "保留银行汇款回执" },
      { key: "paper_mark", name: "论文首页（含本课题资助编号标注）", required: true, hint: "结题审计核心佐证材料" },
      { key: "polish", name: "润色/翻译服务合同与校对稿（如涉及）", required: false, hint: "英文润色或外文翻译时补充" },
    ],
  },
  labor: {
    label: "劳务费与专家咨询费",
    standardHint: "严禁向有工资性收入的课题组成员发放劳务费；须实名直发本人银行卡，附工作量/评审证明。",
    items: [
      { key: "sheet", name: "劳务费/咨询费发放签领表（含本人签字）", required: true, hint: "写明工作内容、天数与金额" },
      { key: "identity", name: "领款人身份证号与本人银行卡信息", required: true, hint: "必须打入本人实名银行卡" },
      { key: "workload", name: "助研工作量记录 / 专家评审意见表", required: true, hint: "体现实际科研贡献或咨询内容" },
      { key: "tax", name: "项目负责人签批与个税申报单", required: true, hint: "由财务系统生成并核对个税" },
      { key: "expert_id", name: "校外专家职称/单位证明（咨询费适用）", required: false, hint: "按正高/副高对应标准核发" },
    ],
  },
  conference: {
    label: "会议与学术交流费",
    standardHint: "参会或办会均须留存正式通知、日程与签到/注册证明，并按标准控制伙食与场地支出。",
    items: [
      { key: "notice", name: "正式会议通知 / 会议日程议程", required: true, hint: "体现会议主题、时间与主办单位" },
      { key: "signin", name: "参会注册确认函 / 会议签到表", required: true, hint: "办会须附全体参会人员手签表" },
      { key: "invoice", name: "会务费 / 会议注册费电子发票", required: true, hint: "发票内容与通知一致" },
      { key: "payment", name: "公务卡支付记录 / 对公转账凭证", required: true, hint: "保留付款交易回单" },
      { key: "photos", name: "会议纪要 / 学术交流现场照片", required: false, hint: "用于中期检查与结题汇报" },
    ],
  },
  equipment: {
    label: "设备与软件费",
    standardHint: "达到学校固定资产起点须先办理资产入账与验收手续，大额采购须履行比价或招采程序。",
    items: [
      { key: "apply", name: "仪器设备/软件购置申请审批单", required: true, hint: "说明科研用途与必要性" },
      { key: "contract", name: "采购合同 / 三方询价与比价记录", required: true, hint: "按学校采购限额执行" },
      { key: "invoice", name: "增值税发票与对公付款凭证", required: true, hint: "含型号、数量与单价明细" },
      { key: "asset", name: "固定资产/软件入库验收单", required: true, hint: "资产处登账盖章后方可报销" },
    ],
  },
  other: {
    label: "其他科研业务费",
    standardHint: "任何零星支出均须与课题研究直接相关，保留正规发票、消费明细与非现金支付凭证。",
    items: [
      { key: "invoice", name: "正规电子发票与消费明细清单", required: true, hint: "严禁笼统开具「办公用品一批」" },
      { key: "payment", name: "公务卡 / 对公支付凭证", required: true, hint: "保留完整支付流水" },
      { key: "note", name: "科研相关性说明与经办签字单", required: true, hint: "简述该支出服务于哪项研究任务" },
    ],
  },
};

export function createMaterialsForCategory(categoryName = "", existingItems = null) {
  const type = inferGrantCategoryType(categoryName);
  const tpl = EXPENSE_MATERIAL_TEMPLATES[type] || EXPENSE_MATERIAL_TEMPLATES.other;
  if (Array.isArray(existingItems) && existingItems.length) {
    return existingItems.map((it) => ({
      id: it.id || gcUid("mat"),
      key: it.key || "",
      name: it.name || "佐证材料",
      required: it.required !== false,
      done: Boolean(it.done),
      docId: it.docId || "",
      docTitle: it.docTitle || "",
      hint: it.hint || "",
    }));
  }
  return tpl.items.map((it) => ({
    id: gcUid("mat"),
    key: it.key,
    name: it.name,
    required: it.required,
    done: false,
    docId: "",
    docTitle: "",
    hint: it.hint,
  }));
}

export function getExpenseMaterialStats(expense, categoryName = "") {
  const items = Array.isArray(expense?.materials) && expense.materials.length
    ? expense.materials
    : createMaterialsForCategory(categoryName);
  const req = items.filter((m) => m.required !== false);
  const reqDone = req.filter((m) => m.done).length;
  const totalDone = items.filter((m) => m.done).length;
  const missingReq = req.filter((m) => !m.done);
  return {
    items,
    total: items.length,
    totalDone,
    reqTotal: req.length,
    reqDone,
    missingReq,
    isComplete: req.length > 0 ? reqDone >= req.length : true,
  };
}

/* 3. Project Full-Lifecycle Archive Dossier Templates (课题全周期保障档案) */
export const GRANT_LIFECYCLE_STAGES = [
  { key: "init", label: "立项阶段" },
  { key: "exec", label: "执行过程" },
  { key: "mid", label: "中期检查" },
  { key: "close", label: "结题审计" },
];

export const DEFAULT_GRANT_ARCHIVE_ITEMS = [
  { key: "approval_notice", stage: "init", name: "立项通知书 / 批准文件", required: true, hint: "明确立项编号、资助金额与起止周期" },
  { key: "proposal_contract", stage: "init", name: "申请书与计划任务书（合同书）", required: true, hint: "含研究目标、考核指标与签章页" },
  { key: "budget_plan", stage: "init", name: "核定经费预算明细表", required: true, hint: "各科目预算额度与财务入账凭证" },
  { key: "kickoff_log", stage: "exec", name: "开题论证 / 阶段调研与会议纪要", required: false, hint: "体现研究过程轨迹" },
  { key: "budget_adjust", stage: "exec", name: "预算科目调剂审批单（如有）", required: false, hint: "跨科目调整预算须留存审批单" },
  { key: "outputs", stage: "exec", name: "阶段性成果佐证（论文/报告/专利）", required: true, hint: "须含本课题项目编号资助标注" },
  { key: "midterm_report", stage: "mid", name: "中期检查报告与经费执行情况表", required: true, hint: "核查阶段进度与经费执行率" },
  { key: "final_report", stage: "close", name: "最终研究报告与成果汇总材料", required: true, hint: "对照任务书指标逐项验收" },
  { key: "final_account", stage: "close", name: "科研经费决算表（财务处审签版）", required: true, hint: "逐笔账目与财务系统核对一致" },
  { key: "conclusion_cert", stage: "close", name: "结题验收证书 / 鉴定意见书", required: true, hint: "归档留存作为后续申报前置业绩" },
];

export function createDefaultGrantArchives(existingArchives = null) {
  if (Array.isArray(existingArchives) && existingArchives.length) {
    return existingArchives.map((a) => ({
      id: a.id || gcUid("arc"),
      key: a.key || "",
      stage: a.stage || "init",
      name: a.name || "归档材料",
      required: a.required !== false,
      done: Boolean(a.done),
      docId: a.docId || "",
      docTitle: a.docTitle || "",
      hint: a.hint || "",
      note: a.note || "",
    }));
  }
  return DEFAULT_GRANT_ARCHIVE_ITEMS.map((item) => ({
    id: gcUid("arc"),
    ...item,
    done: false,
    docId: "",
    docTitle: "",
    note: "",
  }));
}

export function getGrantArchiveStats(grant) {
  const list = createDefaultGrantArchives(grant?.archives);
  const req = list.filter((a) => a.required !== false);
  const reqDone = req.filter((a) => a.done).length;
  const totalDone = list.filter((a) => a.done).length;
  return {
    list,
    total: list.length,
    totalDone,
    reqTotal: req.length,
    reqDone,
    missingReq: req.filter((a) => !a.done),
  };
}

/* 4. Built-in Chinese University Research Grant Compliance Standards & Reference Guide */
export const GRANT_COMPLIANCE_GUIDE = [
  {
    id: "travel",
    title: "差旅与调研费标准",
    badge: "高频审查",
    rules: [
      "交通等级：普通教师一般限高铁二等座、动车二等座、飞机经济舱；超标准部分个人自理。",
      "住宿限额（参考标准）：一般省会/地级市约 350–450 元/天，北上广深等一线城市约 500 元/天（以本校财务最新标准为准）。",
      "补助标准：伙食补助通常 100 元/天、市内交通 80 元/天；会议通知注明食宿统一安排的，不得重复领取补助。",
      "必交单据：出差审批单 + 车票/机票行程单 + 住宿发票水单 + 公务卡刷卡记录 + 会议通知/调研证明。",
    ],
  },
  {
    id: "settlement",
    title: "发票抬头、支付结算与执行期红线",
    badge: "一票否决",
    rules: [
      "结算方式：原则上须通过公务卡刷卡或学校对公银行转账结算，严禁白条收据或大额现金支付。",
      "发票规范：抬头必须为学校全称及纳税人识别号；办公用品、图书、数据等须附逐项明细清单，禁开「一批」。",
      "周期约束：发票开具日期与经济业务发生日期均须在课题立项开始至结题截止周期内。",
    ],
  },
  {
    id: "labor",
    title: "劳务费与专家咨询费规范",
    badge: "审计重点",
    rules: [
      "发放对象：劳务费仅限发给参与研究的在读研究生、博士后、临时聘用人员，严禁向有工资性收入的项目负责人/本校在编成员发放。",
      "实名直发：必须填写领款人身份证号与本人实名银行卡，由财务直发至个人账户并依法代扣个税。",
      "专家咨询费：按专家职称（正高/副高/其他）及半天/天标准核发，须附专家签字的评审意见表或咨询记录。",
    ],
  },
  {
    id: "publish_asset",
    title: "版面费、图书数据与固定资产入库",
    badge: "佐证核心",
    rules: [
      "论文标注：使用课题经费报销版面费/审稿费的论文，必须在首页/致谢中明确标注本课题名称与立项编号。",
      "资产入库：图书、软件、仪器设备达到固定资产建账标准（通常单价≥1000元）须先办资产入库验收单，再贴票报销。",
      "大额采购：单笔采购达到学校比价/招采起点（常见 ≥1万元/2万元）须提前履行三方比价或合同审批。",
    ],
  },
  {
    id: "forbidden",
    title: "科研经费严禁列支事项（负面清单）",
    badge: "红线禁报",
    rules: [
      "严禁报销烟酒、茶叶、礼品、购物卡、私人聚餐、景点门票及旅游费用。",
      "严禁列支个人家庭开支、私人手机话费/宽带、罚款、滞纳金、捐款赞助等无关支出。",
      "严禁虚构调研、拆分开票规避审批、无预算调剂审批擅自超科目大额列支。",
    ],
  },
];

const FORBIDDEN_KEYWORDS = /烟酒|香烟|茅台|白酒|红酒|茶叶|礼品|购物卡|代金券|超市卡|景点|门票|旅游|个人聚餐|私人|罚款|滞纳金|违约金|捐款|KTV|按摩|足浴/i;

/* 5. Real-Time Compliance Audit Engine for Any Single Expense */
export function evaluateExpenseCompliance(expense, grant, categoryName = "") {
  const warnings = [];
  if (!expense) return warnings;

  const titleAndNote = `${expense.title || ""} ${expense.note || ""}`;
  const amt = Number(expense.amount) || 0;
  const catType = inferGrantCategoryType(categoryName);

  // Rule 1: Forbidden item red-line
  const badHit = titleAndNote.match(FORBIDDEN_KEYWORDS);
  if (badHit) {
    warnings.push({
      level: "error",
      code: "forbidden",
      message: `疑似触碰禁报红线关键词「${badHit[0]}」：高校科研经费严禁列支烟酒礼品、旅游门票、罚款等个人/非科研费用`,
    });
  }

  // Rule 2: Grant period check
  if (grant && expense.date) {
    if (grant.startDate && expense.date < grant.startDate) {
      warnings.push({
        level: "error",
        code: "before_start",
        message: `发生日期（${expense.date}）早于课题立项开始日期（${grant.startDate}），跨期票据易被财务退回`,
      });
    }
    if (grant.endDate && expense.date > grant.endDate) {
      warnings.push({
        level: "error",
        code: "after_end",
        message: `发生日期（${expense.date}）晚于课题结题截止日期（${grant.endDate}），须核实延期批文`,
      });
    }
  }

  // Rule 3: Budget overrun check (excluding self when editing)
  if (grant && amt > 0) {
    const others = (grant.expenses || []).filter((e) => e.id !== expense.id);
    const catObj = (grant.categories || []).find((c) => c.id === expense.categoryId);
    if (catObj) {
      const catUsed = others.filter((e) => e.categoryId === catObj.id).reduce((s, e) => s + (Number(e.amount) || 0), 0);
      if (catUsed + amt > (Number(catObj.budget) || 0)) {
        const over = catUsed + amt - (Number(catObj.budget) || 0);
        warnings.push({
          level: "warn",
          code: "cat_over",
          message: `「${catObj.name}」科目将超预算 ${formatMoney(over)}（需先办预算调剂审批单）`,
        });
      }
    }
    const totalUsed = others.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    if (totalUsed + amt > (Number(grant.totalBudget) || 0)) {
      warnings.push({
        level: "error",
        code: "total_over",
        message: `累计支出将超出课题总经费 ${formatMoney(totalUsed + amt - (Number(grant.totalBudget) || 0))}`,
      });
    }
  }

  // Rule 4: Category-specific compliance hints
  if (catType === "travel" && amt >= 3000) {
    warnings.push({
      level: "info",
      code: "travel_cap",
      message: "大额差旅建议复核住宿日标准上限（一般城市约350–450元/天、一线约500元/天）及二等座/经济舱凭证",
    });
  } else if (catType === "publish") {
    const codeTip = grant?.code ? `（编号 ${grant.code}）` : "";
    warnings.push({
      level: "info",
      code: "publish_mark",
      message: `版面/审稿费报销提醒：请确认论文首页已规范标注本课题资助编号${codeTip}，并附录用通知`,
    });
  } else if (catType === "labor" && amt > 0) {
    warnings.push({
      level: "info",
      code: "labor_rule",
      message: "劳务/咨询费合规提醒：仅限非在编助研/校外专家，须实名发至本人银行卡并附签领表与工作量记录",
    });
  } else if ((catType === "data" || catType === "equipment") && amt >= 1000) {
    warnings.push({
      level: "info",
      code: "asset_check",
      message: amt >= 10000
        ? "单笔 ≥ 1万元采购：请备齐采购合同/三方比价记录、电子发票及固定资产/资料入库验收单"
        : "单笔 ≥ 1000元资料/设备：请核对是否需办理图书或固定资产入库验收单",
    });
  }

  // Rule 5: Material completeness warning when submitting/reimbursed
  const matStats = getExpenseMaterialStats(expense, categoryName);
  if ((expense.status === "reviewing" || expense.status === "reimbursed") && !matStats.isComplete) {
    warnings.push({
      level: "warn",
      code: "missing_docs",
      message: `当前状态为「${expense.status === "reimbursed" ? "已报销" : "审核中"}」，尚缺 ${matStats.missingReq.length} 项必交材料：${matStats.missingReq.map((m) => m.name.split("（")[0]).join("、")}`,
    });
  }

  return warnings;
}

/* 6. Auto-tick materials when user pastes text mentioning them (for AI/local autofill) */
export function autoTickMaterialsFromText(materials, rawText = "") {
  const txt = String(rawText || "");
  if (!txt || !Array.isArray(materials)) return materials;
  const rules = [
    ["approval", /审批单|审批表|已审批|出差申请/],
    ["transport", /高铁票|火车票|机票|行程单|动车|车票|滴滴|打车/],
    ["hotel", /住宿|酒店|水单|房费/],
    ["payment", /公务卡|刷卡|转账|回单|支付记录|微信|支付宝|已付/],
    ["evidence", /会议通知|邀请函|调研证明|访谈/],
    ["invoice", /电子发票|增值税发票|发票|开票|税票/],
    ["order", /订单|清单|购物明细|授权协议/],
    ["acceptance", /验收单|入库单|领用单/],
    ["notice", /录用通知|收费通知|会议通知|日程/],
    ["paper_mark", /标注|项目编号|论文首页|基金号/],
    ["sheet", /签字单|签领表|发放表|已签字/],
    ["identity", /身份证|银行卡/],
    ["workload", /工作量|评审意见|咨询记录/],
    ["signin", /签到表|注册确认/],
    ["contract", /合同|比价/],
    ["asset", /固定资产|入库验收/],
  ];
  return materials.map((m) => {
    if (m.done) return m;
    const hit = rules.find(([k, re]) => m.key === k && re.test(txt));
    return hit ? { ...m, done: true } : m;
  });
}

/* 7. SiYuan Standardized Markdown Archive Generators */
export function buildExpenseArchiveMarkdown(grant, expense, categoryName) {
  const stats = getExpenseMaterialStats(expense, categoryName);
  const warnings = evaluateExpenseCompliance(expense, grant, categoryName);
  const tpl = EXPENSE_MATERIAL_TEMPLATES[inferGrantCategoryType(categoryName)] || EXPENSE_MATERIAL_TEMPLATES.other;

  const lines = [
    `# 报销材料归档 · ${expense.title}`,
    ``,
    `> **所属课题**：${grant.name}（${grant.code || grant.source || "科研课题"}）`,
    `> **预算科目**：${categoryName} ｜ **金额**：${formatMoney(expense.amount)} ｜ **发生日期**：${expense.date || todayISO()}`,
    `> **报销状态**：${expense.status === "reimbursed" ? "已报销" : expense.status === "reviewing" ? "审核中" : "待报销"} ｜ **必交材料齐套率**：${stats.reqDone}/${stats.reqTotal}`,
    ``,
    `## 一、佐证材料核对清单（${tpl.label}）`,
    ``,
    ...stats.items.map((m) => `- [${m.done ? "x" : " "}] ${m.required ? "**[必交]** " : "[可选] "}${m.name}${m.hint ? ` —— *${m.hint}*` : ""}`),
    ``,
    `## 二、合规自检与制度提醒`,
    ``,
    `- **科目制度要点**：${tpl.standardHint}`,
    ...(warnings.length ? warnings.map((w) => `- ${w.level === "error" ? "🔴" : w.level === "warn" ? "🟠" : "🔵"} ${w.message}`) : [`- 🟢 当前字段与预算周期核验通过`]),
    ``,
    `## 三、电子发票 / 支付凭证 / 审批单附件区`,
    ``,
    `> 请将 PDF 电子发票、公务卡刷卡截图、出差审批单、会议通知或论文首页直接拖入下方归档：`,
    ``,
    `- 电子发票原件：`,
    `- 支付/公务卡记录截图：`,
    `- 审批单 / 通知 / 签字页扫描件：`,
    ``,
    expense.note ? `## 四、经办备注\n\n${expense.note}\n` : "",
  ];
  return lines.filter((l) => l !== undefined).join("\n");
}

export function buildGrantArchiveItemMarkdown(grant, archiveItem) {
  const stageLabel = GRANT_LIFECYCLE_STAGES.find((s) => s.key === archiveItem.stage)?.label || "课题档案";
  return [
    `# ${archiveItem.name} · ${grant.name}`,
    ``,
    `> **课题全称**：${grant.name}`,
    `> **立项编号**：${grant.code || "待补充"} ｜ **资助来源**：${grant.source || "科研课题"} ｜ **负责人**：${grant.pi || "YING"}`,
    `> **立项总额**：${formatMoney(grant.totalBudget)} ｜ **执行周期**：${grant.startDate || "—"} 至 ${grant.endDate || "—"}`,
    `> **档案阶段**：${stageLabel}（${archiveItem.required ? "结题必交材料" : "过程佐证材料"}）`,
    ``,
    `## 材料说明与核查要点`,
    ``,
    `- ${archiveItem.hint || "请归档完整盖章扫描件或可编辑原件"}`,
    `- [ ] 核对文件盖章、项目编号（${grant.code || "待填"}）与负责人签字完整`,
    `- [ ] 备份 PDF 扫描件与 Word/Excel 原件`,
    ``,
    `## 原件 / 扫描件粘贴区`,
    ``,
    `> 直接将 PDF / 图片 / 表格附件拖入此处保存，主页「科研经费」会自动关联直达本页。`,
    ``,
  ].join("\n");
}
