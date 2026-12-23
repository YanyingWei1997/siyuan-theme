/* Proposal Writing & Fund Prompt Management Engine (课题写作与分类型提示词管理引擎)
   - Manages distinct fund categories (国社科 / 教育部人文社科 / 省部级哲社 / 国家自科 NSFC / 教改与横向)
   - Each category owns reusable section prompts, blank skeletons, word limits & compliance redlines
   - Each concrete proposal owns unique research elements, chapter progress, linked SiYuan docs & fund promotion */

import { todayISO, addDaysISO } from "./utils/date.js";

export const PROPOSAL_STAGES = [
  { key: "topic", label: "选题打磨", tone: "muted" },
  { key: "outline", label: "框架论证", tone: "teal" },
  { key: "drafting", label: "初稿撰写", tone: "accent" },
  { key: "review", label: "专家审校", tone: "amber" },
  { key: "submitted", label: "已提交申报", tone: "purple" },
  { key: "funded", label: "已立项", tone: "success" },
];

export const SECTION_STATUSES = [
  { key: "todo", label: "未开始", next: "writing" },
  { key: "writing", label: "撰写中", next: "done" },
  { key: "done", label: "已完稿", next: "todo" },
];

export const PROMPT_VARIABLES = [
  { token: "{{题目}}", label: "课题题目", field: "title" },
  { token: "{{课题类别}}", label: "课题类别", field: "categoryName" },
  { token: "{{研究对象}}", label: "研究对象", field: "target" },
  { token: "{{核心困境}}", label: "现实痛点/困境", field: "problem" },
  { token: "{{理论基础}}", label: "理论视角", field: "theory" },
  { token: "{{研究方法}}", label: "研究方法", field: "method" },
  { token: "{{数据情境}}", label: "数据与案例情境", field: "dataContext" },
  { token: "{{预期产出}}", label: "政策/学术产出", field: "output" },
  { token: "{{字数限制}}", label: "本节字数要求", field: "wordLimitText" },
  { token: "{{参考骨架}}", label: "思源参考骨架", field: "refSnippet" },
];

export function createDefaultProposalCategories() {
  return [
    {
      id: "pcat-nsfc-ss",
      name: "国家社科基金（活页）",
      shortName: "国社科",
      color: "#c96442",
      fundLevel: "国家级",
      redlines: [
        "论证活页严禁以任何形式透露申请人姓名、所在单位、已发表论文作者信息及前期课题负责人信息。",
        "选题说明严格控制在 300 字以内（含标点符号），开篇直奔核心问题，忌泛泛背景铺垫。",
        "避免「A+B+C 简单拼装」式子课题，各子课题之间须有递进因果或识别→机制→政策闭环。",
      ],
      prompts: [
        {
          id: "pp-ss-topic",
          sectionName: "选题说明（≤300字）",
          wordLimit: 300,
          roleTag: "核心开篇",
          skeleton:
            "推动【背景目标】，是【重要纽带】。当前，【研究对象】面临【三重现实困境】，制约【转化目标】。鉴于此，如何【刻画/识别 A】？如何【区分/检验 B】？如何【模拟/破解 C】？研究立足【理论基础】，结合【研究方法】系统回应上述问题，为【预期产出】提供依据。",
          prompt:
            "你是国家社科基金评审专家与顶尖学术写作顾问。请根据以下课题要素撰写「选题说明」：\n- 课题题目：{{题目}}\n- 研究对象：{{研究对象}}\n- 现实困境：{{核心困境}}\n- 理论基础：{{理论基础}}\n- 研究方法：{{研究方法}}\n- 预期产出：{{预期产出}}\n\n要求：\n1. {{字数限制}}（严格控制含标点在 260-295 字之间，并给出精确字数统计）；\n2. 逻辑紧凑：背景定位 → 现实三重困境 → 递进设问 → 理论与方法闭环 → 政策/实践依据；\n3. 语言克制凝练，禁止空话套话，绝对不出现个人信息。\n4. 若下方提供了参考骨架，请吸收其节奏而非照抄原句：\n{{参考骨架}}",
          checklist: "含标点 ≤300 字；有明确问题递进；未泄露单位与姓名",
        },
        {
          id: "pp-ss-basis",
          sectionName: "一、选题依据（研究意义与文献评述）",
          wordLimit: 1800,
          roleTag: "立项逻辑",
          skeleton:
            "1. 战略与现实背景（国家政策锚点 + 现实堵点）\n2. 国内外研究现状按「问题脉络」而非「作者罗列」分三条主线评述\n3. 精准凝练 3 个既有文献缺口，并逐一对应本研究的破题切入点。",
          prompt:
            "请为国家社科基金活页《{{题目}}》撰写「一、选题依据」的论证正文：\n- 研究对象与困境：{{研究对象}}｜{{核心困境}}\n- 理论视角：{{理论基础}}\n- 数据情境：{{数据情境}}\n\n写作要求：\n1. {{字数限制}}；\n2. 文献评述严禁写成「张三(2020)认为…李四(2021)认为…」的流水账，必须按理论争论/机制分歧归纳为 3 条主线，每条末尾点出局限；\n3. 最后一段用「学术价值 + 应用价值」收束，突出不可替代性；\n4. 严格遵守活页匿名规范，不得出现真实作者与单位。",
          checklist: "评述按问题主线归纳；缺口与后文研究内容一一对应；活页匿名",
        },
        {
          id: "pp-ss-content",
          sectionName: "二、研究内容、框架与重难点",
          wordLimit: 2400,
          roleTag: "主体设计",
          skeleton:
            "【总体框架】总问题拆解为 4 个递进子研究：现状测度/事实识别 → 机理检验/实验识别 → 异质性与机制边界 → 政策模拟与制度设计。\n【重点难点】写清「难在哪里 + 具体破解方案」。",
          prompt:
            "请为国家社科基金《{{题目}}》设计并撰写「二、研究内容、总体框架与重点难点」：\n- 核心困境：{{核心困境}}\n- 理论基础：{{理论基础}}\n- 研究方法与数据：{{研究方法}}｜{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：\n1. {{字数限制}}；\n2. 设计 4 个逻辑递进的子课题（明确前一个子课题的输出如何作为下一个子课题的输入，杜绝拼盘）；\n3. 用结构化列表给出「研究重点（2条）」「研究难点（2条）」及对应的可执行破解手段；\n4. 给出一个清晰的技术路线文字图（可直接转 Mermaid/框图）。",
          checklist: "子课题之间递进闭环；重难点配具体破解方案；与研究方法严丝合缝",
        },
        {
          id: "pp-ss-innovation",
          sectionName: "三、思路方法、创新之处与预期成果",
          wordLimit: 1200,
          roleTag: "亮点击穿",
          skeleton:
            "1. 研究方法落地细节（识别策略/实验分组/内生性处理）\n2. 创新之处严格限 3 点（视角/理论机制/方法或数据），每点先讲「现有做法」再讲「本文突破」\n3. 预期成果与社会效益（论文 + 资政报告/合同示范条款）。",
          prompt:
            "请为《{{题目}}》撰写「三、思路方法、创新之处与预期成果」：\n- 研究方法：{{研究方法}}\n- 数据情境：{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：\n1. {{字数限制}}；\n2. 方法部分写到可复现颗粒度（变量测度、样本量/抽样、识别策略或实验处理组设计），不喊方法名词口号；\n3. 创新之处凝练为 3 条，克制有证据，禁用「首次填补空白」等浮夸表述。",
          checklist: "方法写到可操作颗粒度；创新点 ≤3 条且有参照系；成果务实可核验",
        },
        {
          id: "pp-ss-audit",
          sectionName: "四、评审专家对抗式挑刺与改稿",
          wordLimit: 1000,
          roleTag: "终检审校",
          skeleton:
            "模拟 3 位匿名通信评审专家（学科大同行 / 方法小同行 / 政策应用专家）逐项打分与挑刺，并给出最小改动提分方案。",
          prompt:
            "请扮演国家社科基金匿名通信评审专家，对课题《{{题目}}》当前论证进行严格对抗式审稿：\n- 研究对象与困境：{{研究对象}}｜{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n\n请输出：\n1. 最可能被「一票否决」的 3 个硬伤（选题撞题/范围过大/识别不严密/论证割裂）；\n2. 活页匿名与字数/格式隐患自查清单；\n3. 针对每个硬伤给出可直接替换的修改句式或补救设计。",
          checklist: "排查撞题风险；核对匿名合规；逐条落实硬伤修补",
        },
      ],
    },
    {
      id: "pcat-moe",
      name: "教育部人文社科项目",
      shortName: "教育部",
      color: "#2b4c7e",
      fundLevel: "省部级",
      redlines: [
        "申请书 B 表（论证活页）同样严格匿名，不得透露申请人姓名、单位、前期主持项目编号。",
        "题目要小切口深挖掘，忌大而空（一般 18～28 字，明确对象 + 核心机制 + 情境/目标）。",
        "重视前期研究基础与本课题的逻辑延续性（A 表展示前期成果，B 表只谈学术积累思路）。",
      ],
      prompts: [
        {
          id: "pp-moe-title",
          sectionName: "题目打磨与选题论证",
          wordLimit: 800,
          roleTag: "破题定调",
          skeleton:
            "候选题目 5 个（问题驱动型 / 机制识别型 / 政策评估型）→ 撞题风险排查 → 最终推荐题目与核心研究问题表述。",
          prompt:
            "你是教育部人文社科一般项目评审专家。请围绕主题《{{题目}}》进行题目优化与选题定调：\n- 研究对象：{{研究对象}}\n- 核心困境：{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n\n请输出：\n1. 诊断原题目在切口大小、机制明确度、学科契合度上的问题；\n2. 提供 4 个高立项率改写备选题目（18-28字，各有侧重）并推荐最优 1 个；\n3. 给出 500 字以内的核心立项陈述段落。",
          checklist: "题目 18-28 字；切口具体；与近年已立项题目有清晰差异化",
        },
        {
          id: "pp-moe-lit",
          sectionName: "国内外研究现状与评述",
          wordLimit: 1600,
          roleTag: "文献综述",
          skeleton:
            "按「理论渊源 → 实证进展 → 情境争鸣」三板块梳理，最后集中列出 3 个待填补的研究缺口。",
          prompt:
            "请为教育部人文社科项目《{{题目}}》撰写「国内外研究现状及研究意义」：\n- 理论基础：{{理论基础}}\n- 核心困境：{{核心困境}}\n- 数据情境：{{数据情境}}\n\n要求：{{字数限制}}，中西文献兼顾，评大于述，用清晰小标题组织，末尾自然过渡到本文核心研究问题。",
          checklist: "近 5 年顶刊文献占比高；有评有述；自然引出研究缺口",
        },
        {
          id: "pp-moe-design",
          sectionName: "研究内容、方法与技术路线",
          wordLimit: 2200,
          roleTag: "方案主体",
          skeleton:
            "研究目标（总目标+3分目标）→ 3-4个递进研究模块 → 实证/实验/田野方法细节 → 重点难点与创新点。",
          prompt:
            "请为教育部人文社科项目《{{题目}}》撰写「研究内容、拟突破的重难点、研究思路与方法」：\n- 研究对象：{{研究对象}}\n- 研究方法：{{研究方法}}\n- 数据情境：{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：{{字数限制}}，模块间逻辑闭环，清楚交代数据来源、样本获取可行性与核心识别策略。",
          checklist: "数据可获取性说明充分；技术路线步骤清晰；经费与进度匹配",
        },
      ],
    },
    {
      id: "pcat-prov",
      name: "省部级哲社基金（省社科 / 规划办）",
      shortName: "省社科",
      color: "#2f5d50",
      fundLevel: "省部级",
      redlines: [
        "高度重视「地方实情 + 政策转化」：须紧扣区域/县域/特色产业的真实痛点与可落地抓手。",
        "避免把国家级宏大叙事生搬硬套，强调「全国规律/理论机制 + 地方典型样本 + 可操作决策建议」。",
        "预期成果中应包含面向地方党政部门的决策咨询报告或可嵌入业务的示范条款/方案。",
      ],
      prompts: [
        {
          id: "pp-prov-topic",
          sectionName: "选题说明与地方切入点（≤300字）",
          wordLimit: 300,
          roleTag: "地方破题",
          skeleton:
            "在【背景】下，【主体】面临【结构性困境】。本研究旨在破解这一【困境】，立足【理论基础】，构建【框架】，采用【整合路径】，为【地方政策与实践产出】提供决策依据。",
          prompt:
            "请为省部级哲学社会科学规划课题《{{题目}}》撰写「选题说明」：\n- 研究对象：{{研究对象}}\n- 核心困境：{{核心困境}}\n- 理论基础：{{理论基础}}\n- 研究方法与案例地：{{研究方法}}｜{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：\n1. {{字数限制}}（含标点严格 ≤295 字）；\n2. 既要有扎实学理框架，又要鲜明体现地方现实痛点与政策落地价值；\n3. 参考骨架如下：\n{{参考骨架}}",
          checklist: "含标点 ≤300 字；突出地方痛点与政策转化抓手",
        },
        {
          id: "pp-prov-body",
          sectionName: "活页主体论证（现状·内容·路径）",
          wordLimit: 2500,
          roleTag: "整合论证",
          skeleton:
            "一、问题提出与区域现实紧迫性\n二、研究内容（3大递进板块：摸底识别 → 机制剖析 → 政策与工具箱设计）\n三、调研方法、样本县/企业设计与可行性保障。",
          prompt:
            "请为省部级社科课题《{{题目}}》撰写活页主体论证：\n- 核心困境：{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n- 数据与调研情境：{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：{{字数限制}}，突出田野调研/实验设计与地方财政/政策约束模拟，落地性强。",
          checklist: "调研路径真实可行；政策建议具象到部门/条款层面",
        },
      ],
    },
    {
      id: "pcat-nsfc",
      name: "国家自然科学基金（NSFC）",
      shortName: "自科NSFC",
      color: "#065279",
      fundLevel: "国家级",
      redlines: [
        "严格区分「工程/现象问题」与「关键科学问题」：必须提炼出可检验的机理、规律或数理/计算瓶颈。",
        "立项依据讲清「为什么现在必须做、为什么现有方法解不了、为什么我的核心科学假说能解」。",
        "研究目标、研究内容、关键科学问题、技术路线四者必须编号呼应、严密闭合。",
      ],
      prompts: [
        {
          id: "pp-nsfc-bg",
          sectionName: "1.1 立项依据与科学假说",
          wordLimit: 2200,
          roleTag: "科学假说",
          skeleton:
            "重大现实/学科需求 → 现有理论/方法的核心瓶颈（非简单缺陷罗列）→ 前期预研观察到的反直觉现象 → 提出核心科学假说与研究切入点。",
          prompt:
            "请为国家自然科学基金《{{题目}}》撰写「立项依据与研究意义」：\n- 研究对象与瓶颈：{{研究对象}}｜{{核心困境}}\n- 理论基础：{{理论基础}}\n- 方法与数据：{{研究方法}}｜{{数据情境}}\n\n要求：{{字数限制}}，严密构建「现象→科学矛盾→文献评述→核心科学假说」推理链，语言精准客观，避免形容词堆砌。",
          checklist: "提出可证伪的核心科学假说；瓶颈直指机理而非表面现象",
        },
        {
          id: "pp-nsfc-content",
          sectionName: "2.1 研究目标、内容与关键科学问题",
          wordLimit: 1800,
          roleTag: "四维闭环",
          skeleton:
            "研究目标（1段总领）→ 3个递进研究内容（每项含输入、建模/实验步骤、输出指标）→ 拟解决的 2 个关键科学问题。",
          prompt:
            "请为国家自然科学基金《{{题目}}》撰写「研究目标、研究内容与拟解决的关键科学问题」：\n- 核心困境：{{核心困境}}\n- 理论与方法：{{理论基础}}｜{{研究方法}}\n- 预期产出：{{预期产出}}\n\n要求：{{字数限制}}，凝练 2 个真正具备理论深度与共性的关键科学问题，并与 3 项研究内容一一对应。",
          checklist: "关键科学问题 ≤2 个且具共性；研究内容与科学问题一一映射",
        },
        {
          id: "pp-nsfc-route",
          sectionName: "2.2 研究方案、技术路线与特色创新",
          wordLimit: 1800,
          roleTag: "可行性论证",
          skeleton:
            "具体模型/实验设计（含识别策略、变量定义、基准与鲁棒性验证）→ 可行性分析（理论+数据+算力/团队）→ 2-3条特色与创新。",
          prompt:
            "请为国家自然科学基金《{{题目}}》撰写「研究方案、技术路线、可行性分析及特色创新」：\n- 研究方法：{{研究方法}}\n- 数据情境：{{数据情境}}\n- 预期产出：{{预期产出}}\n\n要求：{{字数限制}}，方案具备评审专家一眼可信的可执行细节，可行性有理有据。",
          checklist: "模型/实验步骤可复现；可行性覆盖理论、数据与前期基础",
        },
      ],
    },
    {
      id: "pcat-edu",
      name: "教改 / 校级 / 横向咨询课题",
      shortName: "教改横向",
      color: "#786855",
      fundLevel: "校级/横向",
      redlines: [
        "教改课题须紧扣真实课程痛点（如 AI 赋能教学、项目式实战考核、达成度闭环），给出可量化教学成效指标。",
        "横向/咨询课题须明确甲方需求边界、交付物清单、里程碑验收口径与经费预算拆分。",
      ],
      prompts: [
        {
          id: "pp-edu-plan",
          sectionName: "改革痛点与实施方案设计",
          wordLimit: 1800,
          roleTag: "教学改革",
          skeleton:
            "现状痛点（学生基础分化/实践脱节/AI 作业抄袭）→ 改革总体思路（OBE+项目驱动）→ 教学内容、工具与考核闭环设计 → 可量化成效与推广路径。",
          prompt:
            "请为教改/横向课题《{{题目}}》撰写「立项背景、改革/实施方案与预期成效」：\n- 面向对象与痛点：{{研究对象}}｜{{核心困境}}\n- 理论/方法抓手：{{理论基础}}｜{{研究方法}}\n- 实施情境与产出：{{数据情境}}｜{{预期产出}}\n\n要求：{{字数限制}}，落到具体课程模块、实操案例、评价指标与可复制成果形态。",
          checklist: "痛点真实具体；改革措施可落到课次与评价量表；产出可量化",
        },
      ],
    },
  ];
}

export function createDefaultProposals(categories = []) {
  const today = todayISO();
  const ssCat = categories.find((c) => c.id === "pcat-nsfc-ss") || categories[0];
  return [
    {
      id: "prop-demo-1",
      title: "数字化转型对中小制造企业绿色创新的影响机制与支持政策研究",
      categoryId: ssCat?.id || "pcat-nsfc-ss",
      year: String(new Date().getFullYear()),
      stage: "drafting",
      deadline: addDaysISO(today, 45),
      notebookId: "",
      notebookName: "",
      rootDocId: "",
      rootDocTitle: "",
      linkedGrantId: "",
      elements: {
        target: "中小制造企业与区域数字化公共服务平台",
        problem: "转型初期投入回报周期长、碳排核算不透明诱发「策略性漂绿」、绿色信贷可得性不足",
        theory: "信息不对称、委托代理与波特假说",
        method: "多期双重差分（Staggered DID）+ 企业微观样本调查 + 财政补贴约束政策模拟",
        dataContext: "全国工业企业微观数据库 + 典型制造业集群实地调研与问卷实验",
        output: "高水平学术论文 2-3 篇、产业绿色转型政策咨询报告、中小企业数字化评估指标体系",
      },
      sections: (ssCat?.prompts || []).map((p, idx) => ({
        id: `psec-demo-${idx + 1}`,
        promptId: p.id,
        title: p.sectionName,
        wordLimit: p.wordLimit || 0,
        status: idx === 0 ? "done" : idx === 1 ? "writing" : "todo",
        draft: idx === 0
          ? "推动数字化转型与制造业绿色化协同发展，是培育新质生产力、实现双碳目标的关键路径。当前，中小制造企业在引入工业互联网与能耗监测系统时，面临前期改造成本高、减排绩效难核验以及绿色信贷门槛偏高的多重困境，制约数字红利向实质性绿色创新转化。鉴于此，如何刻画不同类型数字技术对企业实质性与策略性绿色创新的差异化影响？如何识别信息披露改善与融资约束缓解两条核心传导机制？如何在地方财政约束下模拟优选精准补贴组合？研究立足信息不对称与委托代理理论，结合微观面板识别与典型集群调研实验系统回应上述问题，为中小企业绿色转型政策提供依据。"
          : "",
        prevDraft: "",
        annotations: idx === 0
          ? [
              {
                id: "pann-demo-1",
                quote: "前期改造成本高、减排绩效难核验以及绿色信贷门槛偏高的多重困境",
                comment: "此处三重困境紧扣机制链条，可进一步点明“策略性创新”与“实质性创新”的区分。",
                tone: "polish",
                resolved: false,
                createdAt: Date.now() - 1800000,
              },
            ]
          : [],
        docId: "",
        docTitle: "",
        updatedAt: Date.now() - idx * 3600000,
      })),
      createdAt: Date.now() - 86400000 * 3,
      updatedAt: Date.now() - 3600000,
    },
  ];
}

/* Exact character count including Chinese punctuation (matches NSFC/NSSFC strict word-limit rules!) */
export function countProposalChars(text = "") {
  const clean = String(text || "").replace(/\s+/g, "");
  return clean.length;
}

/* Compile a category prompt template with the current proposal's unique research elements */
export function compileProposalPrompt({ promptItem, proposal, category, refSnippet = "" } = {}) {
  const tpl = String(promptItem?.prompt || "").trim();
  if (!tpl) return "";
  const elMap = proposal?.elements || {};
  const limitNum = Number(promptItem?.wordLimit || 0);
  const wordLimitText = limitNum > 0 ? `建议字数约 ${limitNum} 字${limitNum <= 350 ? "（含标点严格不超限）" : ""}` : "按论证充分度合理控制篇幅";
  const skeletonBlock = [
    promptItem?.skeleton ? `【本类课题推荐骨架】\n${promptItem.skeleton}` : "",
    refSnippet ? `【思源「课题模板」参考摘录】\n${refSnippet.slice(0, 1200)}` : "",
  ].filter(Boolean).join("\n\n") || "（无额外参考骨架）";

  const replacements = {
    "{{题目}}": proposal?.title || "（待定题目）",
    "{{课题类别}}": category?.name || "科研课题",
    "{{研究对象}}": elMap.target || "（请在课题要素卡补充研究对象）",
    "{{核心困境}}": elMap.problem || "（请在课题要素卡补充现实痛点/核心困境）",
    "{{理论基础}}": elMap.theory || "（待补充理论视角）",
    "{{研究方法}}": elMap.method || "（待补充研究方法）",
    "{{数据情境}}": elMap.dataContext || "（待补充数据/案例情境）",
    "{{预期产出}}": elMap.output || "（待补充预期成果与政策产出）",
    "{{字数限制}}": wordLimitText,
    "{{参考骨架}}": skeletonBlock,
  };

  let compiled = tpl;
  for (const [token, val] of Object.entries(replacements)) {
    compiled = compiled.split(token).join(val);
  }
  return compiled;
}

/* Build SiYuan Master Index Markdown for a Proposal Fund-Book ("基金本子总纲") */
export function buildProposalRootMarkdown(proposal, category) {
  const el = proposal?.elements || {};
  const redlines = category?.redlines || [];
  const sections = proposal?.sections || [];
  const lines = [
    `# ${proposal.title || "未命名课题本子"}`,
    ``,
    `> [!info] 📑 基金申报本子总纲 · ${category?.name || "科研课题"}（${proposal.year || new Date().getFullYear()}）`,
    `> - **当前阶段**：${PROPOSAL_STAGES.find((s) => s.key === proposal.stage)?.label || "选题打磨"}`,
    proposal.deadline ? `> - **申报截止**：${proposal.deadline}` : null,
    `> - **研究对象**：${el.target || "待补"}`,
    `> - **核心困境**：${el.problem || "待补"}`,
    `> - **理论基础**：${el.theory || "待补"}`,
    `> - **研究方法**：${el.method || "待补"}`,
    `> - **数据/情境**：${el.dataContext || "待补"}`,
    `> - **预期产出**：${el.output || "待补"}`,
    ``,
  ].filter((x) => x !== null);

  if (redlines.length) {
    lines.push(`## ⚠️ 本类课题评审红线与写作约束`, ``);
    redlines.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
    lines.push(``);
  }

  lines.push(`## 📚 章节清单与写作进度`, ``);
  lines.push(`| 序号 | 章节名称 | 字数要求 | 状态 | 思源文档 |`);
  lines.push(`| :---: | :--- | :---: | :---: | :--- |`);
  sections.forEach((sec, idx) => {
    const st = SECTION_STATUSES.find((x) => x.key === sec.status)?.label || "未开始";
    const docCell = sec.docId ? `((${sec.docId} "${String(sec.docTitle || sec.title).replace(/"/g, "'")}"))` : "待创建";
    lines.push(`| ${idx + 1} | ${sec.title} | ${sec.wordLimit ? `${sec.wordLimit}字` : "灵活"} | ${st} | ${docCell} |`);
  });
  lines.push(``);
  return lines.join("\n");
}

/* Build SiYuan Section Document Markdown (with embedded skeleton & prompt reference collapsible callout) */
export function buildProposalSectionMarkdown(proposal, section, promptItem, category) {
  const lines = [
    `# ${section.title}`,
    ``,
    `> [!note] ✍️ 所属课题：《${proposal.title}》（${category?.shortName || category?.name || "课题"}）${section.wordLimit ? ` ｜ **字数参考**：${section.wordLimit} 字` : ""}`,
    promptItem?.checklist ? `> - **自查要点**：${promptItem.checklist}` : null,
    ``,
  ].filter((x) => x !== null);

  if (section.draft && section.draft.trim()) {
    lines.push(section.draft.trim(), ``);
  } else if (promptItem?.skeleton) {
    lines.push(`## 写作骨架参考`, ``, `> ${promptItem.skeleton.replace(/\n/g, "\n> ")}`, ``, `## 正文撰写区`, ``, `（在此开始撰写本节内容...）`, ``);
  } else {
    lines.push(`（在此开始撰写本节内容...）`, ``);
  }

  return lines.join("\n");
}

export const ANNOTATION_TONES = [
  { key: "issue", label: "硬伤必改", color: "#c2413b", bg: "rgba(194, 65, 59, 0.14)" },
  { key: "evidence", label: "补数据/文献", color: "#b7791f", bg: "rgba(183, 121, 31, 0.16)" },
  { key: "polish", label: "表达润色", color: "#2b5fa8", bg: "rgba(43, 95, 168, 0.14)" },
  { key: "keep", label: "亮点保留", color: "#2f5d50", bg: "rgba(47, 93, 80, 0.14)" },
];

/* Build targeted AI revision prompts (compress / polish / critique / revise by annotations / custom) */
export function buildProposalAiActionPrompt({ action = "polish", proposal, section, category, annotations = [], customInstruction = "", selectedQuote = "" } = {}) {
  const title = proposal?.title || "未命名课题";
  const catName = category?.name || "科研基金";
  const redlines = (category?.redlines || []).map((r, i) => `${i + 1}. ${r}`).join("\n");
  const draft = String(section?.draft || "").trim();
  const limit = Number(section?.wordLimit || 0);
  const curChars = countProposalChars(draft);

  const header = [
    `【课题】《${title}》（${catName}）`,
    `【当前章节】${section?.title || "正文"}${limit ? `（字数要求：≤${limit}字，当前 ${curChars} 字）` : `（当前 ${curChars} 字）`}`,
    redlines ? `【本类评审红线】\n${redlines}` : "",
  ].filter(Boolean).join("\n");

  if (action === "compress") {
    const target = limit > 0 ? Math.max(80, Math.round(limit * 0.94)) : Math.max(120, Math.round(curChars * 0.78));
    return `${header}\n\n【任务：精简控字数】\n请在不丢失任何核心问题、理论锚点与方法逻辑的前提下，将下方正文精准压缩至约 ${target} 字${limit ? `（含标点严格不超过 ${limit} 字）` : ""}。删除空洞过渡词与重复修饰，直接输出修订后的完整正文：\n\n${draft}`;
  }
  if (action === "polish") {
    return `${header}\n\n【任务：顶刊基金学术润色】\n请对下方正文进行深度学术润色：1) 去除 AI 套话与形容词堆砌；2) 强化「现实困境 → 科学问题 → 方法闭环」的因果张力；3) 严格遵守匿名与字数规范${limit ? `（含标点 ≤${limit} 字）` : ""}。直接输出修订后的完整正文：\n\n${draft}`;
  }
  if (action === "critique") {
    return `${header}\n\n【任务：匿名通信评审挑刺】\n请扮演严格的国家/省部级基金通信评审专家，指出下方正文中【最致命的 3 个问题】（包括逻辑断层、表述空泛、匿名/字数风险或方法不具体），每条按「原文片段｜评审质疑｜具体修改建议」列出：\n\n${draft}`;
  }
  if (action === "revise_by_notes") {
    const activeNotes = (annotations || []).filter((a) => !a.resolved);
    const notesTxt = activeNotes.length
      ? activeNotes.map((a, i) => `${i + 1}. ${a.quote ? `针对「${a.quote}」：` : ""}${a.comment}`).join("\n")
      : "请结合本类红线进行整体精修";
    return `${header}\n\n【任务：按我的批注定向改稿】\n请逐条落实以下批注意见，同时保持其余优秀表述不变${limit ? `，并控制含标点 ≤${limit} 字` : ""}。直接输出修订后的完整正文：\n\n【待落实批注】\n${notesTxt}\n\n【当前正文】\n${draft}`;
  }
  const quoteLine = selectedQuote ? `\n【重点修改的选中片段】「${selectedQuote}」` : "";
  return `${header}\n\n【我的定向修改指令】\n${customInstruction || "请优化表达并增强论证力度"}${quoteLine}\n\n【当前正文】\n${draft}\n\n请直接输出修订后的完整正文（如为局部润色请保持全文连贯）：`;
}
