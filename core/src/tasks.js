// TaskLens v3 任务目录 —— 注意: 这里没有「steps」数组。
// 每个任务只有两样东西: 目标原子(goals) + 一个世界定义(build)。
// 步骤 = Planner 在现场按目标/状态/技能前后置条件算出来的计划, 不是人写死的流程。
// guidance 只是「动作台词 + 视觉证据规范」的展示层元数据, 挂在每个 affordance 上, 与任务无关。

const hybrid = (minConfidence) => ({ mode: 'hybrid', minConfidence });
const manual = { mode: 'manual', minConfidence: 0 };

/* ---------------- 组装书架 ---------------- */
function bookshelfWorld() {
  return {
    initialObserved: true, // 头戴视角下零件标记默认可见
    objects: [
      { id: 'parts', props: { laid: 'no' } },
      { id: 'LEFT_PANEL', props: { mounted: 'no' } },
      { id: 'RIGHT_PANEL', props: { mounted: 'no' } },
      { id: 'SHELF', props: { placed: 'no' } },
      { id: 'BACK', props: { aligned: 'no' } },
      { id: 'shelf', props: { checked: 'no' } },
    ],
    affordances: [
      {
        obj: 'parts', action: 'layout',
        pre: ['p:parts.laid=no'], add: ['set:parts.laid=yes'], del: [],
        guidance: {
          title: '清点零件',
          instruction: '把左侧板、右侧板和螺丝放到桌面中央。',
          prompt: '我看到了左右侧板。请确认螺丝也在桌面中央。',
          successMessage: '零件清点完成。',
          hint: '如果识别不到，把二维码标记朝上放入画面。',
          requiredMarkers: ['LEFT_PANEL', 'RIGHT_PANEL'],
          verification: hybrid(0.65),
        },
      },
      {
        obj: 'LEFT_PANEL', action: 'mount',
        pre: ['p:LEFT_PANEL.mounted=no', 'p:parts.laid=yes'], add: ['set:LEFT_PANEL.mounted=yes'], del: [],
        guidance: {
          title: '固定左侧板',
          instruction: '将左侧板与第一层横板对齐，拧入两颗螺丝。',
          prompt: '先固定左侧板，注意螺丝孔朝向内侧。',
          successMessage: '左侧板已固定。',
          hint: '检查左侧板是否与横板垂直。',
          requiredMarkers: ['LEFT_PANEL', 'SCREWS'],
          verification: hybrid(0.65),
        },
      },
      {
        obj: 'RIGHT_PANEL', action: 'mount',
        pre: ['p:RIGHT_PANEL.mounted=no', 'p:parts.laid=yes'], add: ['set:RIGHT_PANEL.mounted=yes'], del: [],
        guidance: {
          title: '固定右侧板',
          instruction: '将右侧板与第一层横板对齐，拧入两颗螺丝。',
          prompt: '现在固定右侧板，保持与左侧板平行。',
          successMessage: '右侧板已固定。',
          hint: '如果装反，侧板孔位会无法对齐。',
          requiredMarkers: ['RIGHT_PANEL', 'SCREWS'],
          verification: hybrid(0.65),
        },
      },
      {
        obj: 'SHELF', action: 'place',
        pre: ['p:SHELF.placed=no', 'p:LEFT_PANEL.mounted=yes', 'p:RIGHT_PANEL.mounted=yes'], add: ['set:SHELF.placed=yes'], del: [],
        guidance: {
          title: '安装层板',
          instruction: '把层板放入两侧板之间，确认四角贴合。',
          prompt: '安装层板，先不要完全拧紧。',
          successMessage: '层板已就位。',
          hint: '层板应同时接触左右侧板。',
          requiredMarkers: ['SHELF', 'SCREWS'],
          verification: hybrid(0.65),
        },
      },
      {
        obj: 'BACK', action: 'align',
        pre: ['p:BACK.aligned=no', 'p:SHELF.placed=yes'], add: ['set:BACK.aligned=yes'], del: [],
        guidance: {
          title: '对齐背板',
          instruction: '将背板贴到后侧，检查左右边缘是否齐平。',
          prompt: '对齐背板，注意顶部边缘保持水平。',
          successMessage: '背板对齐完成。',
          hint: '背板歪斜会导致后续层板无法安装。',
          requiredMarkers: ['LEFT_PANEL', 'RIGHT_PANEL', 'SHELF'],
          verification: hybrid(0.65),
        },
      },
      {
        obj: 'shelf', action: 'finalize',
        pre: ['p:shelf.checked=no', 'p:LEFT_PANEL.mounted=yes', 'p:RIGHT_PANEL.mounted=yes', 'p:SHELF.placed=yes', 'p:BACK.aligned=yes'],
        add: ['set:shelf.checked=yes', 'holds(shelf,assembled=true)'], del: [],
        guidance: {
          title: '最终检查',
          instruction: '摇晃书架确认稳定，并检查所有螺丝是否拧紧。',
          prompt: '最后检查稳定性。完成后点击确认。',
          successMessage: '书架组装完成，已记录到你的任务日志。',
          hint: '如果仍有晃动，请重新拧紧连接处。',
          requiredMarkers: ['SHELF', 'SCREWS'],
          verification: manual,
        },
      },
    ],
    baseAtoms: [],
  };
}

/* ---------------- 简单烹饪 ---------------- */
function cookingWorld() {
  return {
    initialObserved: true,
    objects: [
      { id: 'BOARD', props: { prepared: 'no' } },
      { id: 'KNIFE', props: { ready: 'no' } },
      { id: 'POT', props: { filled: 'no', heated: 'no' } },
      { id: 'PLATE', props: { ready: 'no' } },
      { id: 'dish', props: { done: 'no' } },
    ],
    affordances: [
      {
        obj: 'BOARD', action: 'prepare',
        pre: ['p:BOARD.prepared=no'], add: ['set:BOARD.prepared=yes'], del: [],
        guidance: {
          title: '准备砧板',
          instruction: '把砧板放在稳定台面，擦干表面。',
          prompt: '先准备干燥稳定的砧板。',
          successMessage: '砧板已就位。',
          hint: '砧板下垫一块湿布可以防滑。',
          requiredMarkers: ['BOARD'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'KNIFE', action: 'check',
        pre: ['p:KNIFE.ready=no', 'p:BOARD.prepared=yes'], add: ['set:KNIFE.ready=yes'], del: [],
        guidance: {
          title: '检查刀具',
          instruction: '确认刀刃朝向安全方向，食材放在砧板右侧。',
          prompt: '检查刀具和食材位置。',
          successMessage: '刀具与食材已就位。',
          hint: '非惯用手按住食材，手指关节朝向刀刃内侧。',
          requiredMarkers: ['KNIFE', 'BOARD'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'POT', action: 'fill',
        pre: ['p:POT.filled=no', 'p:KNIFE.ready=yes'], add: ['set:POT.filled=yes'], del: [],
        guidance: {
          title: '准备锅具',
          instruction: '把锅放在炉灶中央，加入适量水。',
          prompt: '把锅放到炉灶中央。',
          successMessage: '锅具已就位。',
          hint: '水量不要超过锅体三分之二。',
          requiredMarkers: ['POT'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'POT', action: 'heat',
        pre: ['p:POT.heated=no', 'p:POT.filled=yes'], add: ['set:POT.heated=yes'], del: [],
        guidance: {
          title: '加热',
          instruction: '开火加热，观察锅底和水量。',
          prompt: '加热完成后点击确认。',
          successMessage: '加热完成。',
          hint: '如果水溢出锅，先调小火力。',
          requiredMarkers: ['POT'],
          verification: manual,
        },
      },
      {
        obj: 'PLATE', action: 'prepare',
        pre: ['p:PLATE.ready=no', 'p:POT.heated=yes'], add: ['set:PLATE.ready=yes'], del: [],
        guidance: {
          title: '准备餐盘',
          instruction: '把餐盘放在出餐位置，确认干燥。',
          prompt: '准备干燥餐盘。',
          successMessage: '餐盘已就位。',
          hint: '热锅不要直接放在塑料餐垫上。',
          requiredMarkers: ['PLATE'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'dish', action: 'finish',
        pre: ['p:dish.done=no', 'p:PLATE.ready=yes', 'p:POT.heated=yes'],
        add: ['set:dish.done=yes', 'holds(meal,ready=true)'], del: [],
        guidance: {
          title: '完成出品',
          instruction: '关火并确认台面安全。',
          prompt: '关火后点击确认。',
          successMessage: '烹饪完成，已记录本次任务。',
          hint: '离开厨房前再次确认火源已关闭。',
          requiredMarkers: ['POT', 'PLATE'],
          verification: manual,
        },
      },
    ],
    baseAtoms: [],
  };
}

/* ---------------- 晨间流程 ---------------- */
function morningWorld() {
  return {
    initialObserved: true,
    objects: [
      { id: 'PHONE', props: { packed: 'no' } },
      { id: 'KEYS', props: { packed: 'no' } },
      { id: 'MEDS', props: { checked: 'no' } },
      { id: 'SHOES', props: { on: 'no' } },
      { id: 'BAG', props: { checked: 'no' } },
      { id: 'DOOR', props: { left: 'no' } },
    ],
    affordances: [
      {
        obj: 'PHONE', action: 'pack',
        pre: ['p:PHONE.packed=no'], add: ['set:PHONE.packed=yes'], del: [],
        guidance: {
          title: '带上手机',
          instruction: '确认手机在随身包或口袋中。',
          prompt: '确认手机在随身包或口袋中。',
          successMessage: '手机已确认。',
          hint: '同时检查耳机和工牌。',
          requiredMarkers: ['PHONE'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'KEYS', action: 'pack',
        pre: ['p:KEYS.packed=no'], add: ['set:KEYS.packed=yes'], del: [],
        guidance: {
          title: '带上钥匙',
          instruction: '把钥匙放入固定口袋或包中。',
          prompt: '检查钥匙。',
          successMessage: '钥匙已确认。',
          hint: '把钥匙放在固定位置可以减少遗漏。',
          requiredMarkers: ['KEYS'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'MEDS', action: 'check',
        pre: ['p:MEDS.checked=no'], add: ['set:MEDS.checked=yes'], del: [],
        guidance: {
          title: '确认药品',
          instruction: '如果今天需要服药，确认药品和剂量。',
          prompt: '今天需要服药时点击确认，否则跳过。',
          successMessage: '药品已确认。',
          hint: '用药请遵循医生或药品说明。',
          requiredMarkers: ['MEDS'],
          verification: manual,
        },
      },
      {
        obj: 'SHOES', action: 'wear',
        pre: ['p:SHOES.on=no'], add: ['set:SHOES.on=yes'], del: [],
        guidance: {
          title: '穿好鞋',
          instruction: '确认左右鞋穿好并系紧鞋带。',
          prompt: '检查鞋子和鞋带。',
          successMessage: '鞋子已确认。',
          hint: '出门前检查裤脚和鞋带。',
          requiredMarkers: ['SHOES'],
          verification: hybrid(0.6),
        },
      },
      {
        obj: 'BAG', action: 'check',
        pre: ['p:BAG.checked=no', 'p:PHONE.packed=yes', 'p:KEYS.packed=yes'], add: ['set:BAG.checked=yes'], del: [],
        guidance: {
          title: '检查随身包',
          instruction: '确认钱包、工牌、雨伞等随身物品。',
          prompt: '检查随身包后点击确认。',
          successMessage: '随身包已确认。',
          hint: '根据当天天气决定是否带伞。',
          requiredMarkers: ['PHONE', 'KEYS'],
          verification: manual,
        },
      },
      {
        obj: 'DOOR', action: 'leave',
        pre: ['p:DOOR.left=no', 'p:BAG.checked=yes', 'p:SHOES.on=yes', 'p:MEDS.checked=yes'],
        add: ['set:DOOR.left=yes', 'holds(morning,ready=true)'], del: [],
        guidance: {
          title: '完成出门检查',
          instruction: '确认火源、门锁和灯光。',
          prompt: '最后确认门锁和火源。',
          successMessage: '晨间流程完成。',
          hint: '如果忘记是否锁门，请直接检查门锁。',
          requiredMarkers: [],
          verification: manual,
        },
      },
    ],
    baseAtoms: [],
  };
}

export const TASKS = [
  {
    id: 'bookshelf',
    title: '组装书架',
    category: 'assembly',
    description: '在眼镜引导下完成书架组装：计划由目标现场推导，自动识别零件并纠正装反。',
    estimatedSeconds: 480,
    goals: ['holds(shelf,assembled=true)'],
    build: bookshelfWorld,
  },
  {
    id: 'cooking',
    title: '简单烹饪',
    category: 'cooking',
    description: '第一视角烹饪教练：按目标与前提动态推进，而非固定剧本。',
    estimatedSeconds: 900,
    goals: ['holds(meal,ready=true)'],
    build: cookingWorld,
  },
  {
    id: 'morning',
    title: '晨间流程',
    category: 'routine',
    description: '出门前清单与物品检查：顺序由 Planner 依前提自动编排。',
    estimatedSeconds: 300,
    goals: ['holds(morning,ready=true)'],
    build: morningWorld,
  },
];

export function getTask(templateId) {
  return TASKS.find((task) => task.id === templateId) || null;
}

/**
 * 把 Planner 产出的 Action 映射为 UI 步骤描述符(旧 step 形状的超集)。
 * 注意: 这是展示层; 真正决定下一步做什么的是 Planner。
 */
export function describeAction(action, worldDef, world) {
  if (action.kind === 'act') {
    const aff = (worldDef.affordances ?? []).find((f) => f.obj === action.obj && f.action === action.action);
    const g = aff?.guidance ?? {};
    return {
      stepId: action.label,
      kind: 'act',
      obj: action.obj,
      action: action.action,
      title: g.title ?? `${action.action} ${action.obj}`,
      instruction: g.instruction ?? '',
      prompt: g.prompt ?? g.instruction ?? action.label,
      hint: g.hint ?? '',
      successMessage: g.successMessage ?? '已完成。',
      requiredMarkers: g.requiredMarkers ?? [],
      verification: g.verification ?? { mode: 'hybrid', minConfidence: 0.6 },
    };
  }
  if (action.kind === 'observe') {
    return {
      stepId: action.label, kind: 'observe', obj: action.obj,
      title: `确认 ${action.obj}`,
      instruction: `把 ${action.obj} 放入画面，让我确认当前状态。`,
      prompt: `请把 ${action.obj} 对准镜头。`,
      hint: '', successMessage: '已确认。',
      requiredMarkers: world?.props.has(action.obj) ? [action.obj] : [],
      verification: { mode: 'hybrid', minConfidence: 0.6 },
    };
  }
  return {
    stepId: action.label, kind: action.kind,
    title: action.label, instruction: '', prompt: action.label, hint: '',
    successMessage: '已完成。', requiredMarkers: [],
    verification: { mode: 'manual', minConfidence: 0 },
  };
}
