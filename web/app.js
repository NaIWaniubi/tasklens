const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const MOCK_TASKS = [
  {
    id: 'bookshelf', title: '组装书架', category: 'assembly', description: '六步组装，识别零件并纠正装反。', estimatedSeconds: 480,
    steps: [
      { id: 'identify-parts', title: '清点零件', instruction: '把左侧板、右侧板和螺丝放到桌面中央。', requiredMarkers: ['LEFT_PANEL', 'RIGHT_PANEL'], verification: { mode: 'hybrid', minConfidence: 0.65 }, prompt: '我看到了左右侧板。请确认螺丝也在桌面中央。', successMessage: '零件清点完成。', hint: '把二维码标记朝上放入画面。' },
      { id: 'attach-left', title: '固定左侧板', instruction: '将左侧板与第一层横板对齐，拧入两颗螺丝。', requiredMarkers: ['LEFT_PANEL', 'SCREWS'], verification: { mode: 'hybrid', minConfidence: 0.65 }, prompt: '先固定左侧板，注意螺丝孔朝向内侧。', successMessage: '左侧板已固定。', hint: '检查左侧板是否与横板垂直。' },
      { id: 'attach-right', title: '固定右侧板', instruction: '将右侧板与第一层横板对齐，拧入两颗螺丝。', requiredMarkers: ['RIGHT_PANEL', 'SCREWS'], verification: { mode: 'hybrid', minConfidence: 0.65 }, prompt: '现在固定右侧板，保持与左侧板平行。', successMessage: '右侧板已固定。', hint: '如果装反，侧板孔位会无法对齐。' },
      { id: 'place-shelf', title: '安装层板', instruction: '把层板放入两侧板之间，确认四角贴合。', requiredMarkers: ['SHELF', 'SCREWS'], verification: { mode: 'hybrid', minConfidence: 0.65 }, prompt: '安装层板，先不要完全拧紧。', successMessage: '层板已就位。', hint: '层板应同时接触左右侧板。' },
      { id: 'align-back', title: '对齐背板', instruction: '将背板贴到后侧，检查左右边缘是否齐平。', requiredMarkers: ['LEFT_PANEL', 'RIGHT_PANEL', 'SHELF'], verification: { mode: 'hybrid', minConfidence: 0.65 }, prompt: '对齐背板，注意顶部边缘保持水平。', successMessage: '背板对齐完成。', hint: '背板歪斜会导致后续层板无法安装。' },
      { id: 'final-check', title: '最终检查', instruction: '摇晃书架确认稳定，并检查所有螺丝是否拧紧。', requiredMarkers: ['SHELF', 'SCREWS'], verification: { mode: 'manual', minConfidence: 0 }, prompt: '最后检查稳定性。完成后点击确认。', successMessage: '书架组装完成。', hint: '如果仍有晃动，请重新拧紧连接处。' }
    ]
  },
  {
    id: 'cooking', title: '简单烹饪', category: 'cooking', description: '第一视角烹饪教练，动态调整步骤。', estimatedSeconds: 900,
    steps: [
      { id: 'prepare-board', title: '准备砧板', instruction: '把砧板放在稳定台面，擦干表面。', requiredMarkers: ['BOARD'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '先准备干燥稳定的砧板。', successMessage: '砧板已就位。', hint: '砧板下垫湿布可以防滑。' },
      { id: 'prepare-knife', title: '检查刀具', instruction: '确认刀刃朝向安全方向，食材放在砧板右侧。', requiredMarkers: ['KNIFE', 'BOARD'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '检查刀具和食材位置。', successMessage: '刀具与食材已就位。', hint: '手指关节朝向刀刃内侧。' },
      { id: 'prepare-pot', title: '准备锅具', instruction: '把锅放在炉灶中央，加入适量水。', requiredMarkers: ['POT'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '把锅放到炉灶中央。', successMessage: '锅具已就位。', hint: '水量不要超过锅体三分之二。' },
      { id: 'heat', title: '加热', instruction: '开火加热，观察锅底和水量。', requiredMarkers: ['POT'], verification: { mode: 'manual', minConfidence: 0 }, prompt: '加热完成后点击确认。', successMessage: '加热完成。', hint: '水溢出时先调小火力。' },
      { id: 'plate', title: '准备餐盘', instruction: '把餐盘放在出餐位置，确认干燥。', requiredMarkers: ['PLATE'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '准备干燥餐盘。', successMessage: '餐盘已就位。', hint: '热锅不要放在塑料餐垫上。' },
      { id: 'finish', title: '完成出品', instruction: '关火并确认台面安全。', requiredMarkers: ['POT', 'PLATE'], verification: { mode: 'manual', minConfidence: 0 }, prompt: '关火后点击确认。', successMessage: '烹饪完成。', hint: '离开前再次确认火源关闭。' }
    ]
  },
  {
    id: 'morning', title: '晨间流程', category: 'routine', description: '出门前清单与物品检查，减少遗漏。', estimatedSeconds: 300,
    steps: [
      { id: 'phone', title: '带上手机', instruction: '确认手机在随身包或口袋中。', requiredMarkers: ['PHONE'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '先确认手机。', successMessage: '手机已确认。', hint: '同时检查耳机和工牌。' },
      { id: 'keys', title: '带上钥匙', instruction: '把钥匙放入固定口袋或包中。', requiredMarkers: ['KEYS'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '检查钥匙。', successMessage: '钥匙已确认。', hint: '固定位置可以减少遗漏。' },
      { id: 'meds', title: '确认药品', instruction: '如果今天需要服药，确认药品和剂量。', requiredMarkers: ['MEDS'], verification: { mode: 'manual', minConfidence: 0 }, prompt: '今天需要服药时点击确认，否则跳过。', successMessage: '药品已确认。', hint: '用药遵循医生或药品说明。' },
      { id: 'shoes', title: '穿好鞋', instruction: '确认左右鞋穿好并系紧鞋带。', requiredMarkers: ['SHOES'], verification: { mode: 'hybrid', minConfidence: 0.6 }, prompt: '检查鞋子和鞋带。', successMessage: '鞋子已确认。', hint: '检查裤脚和鞋带。' },
      { id: 'bag', title: '检查随身包', instruction: '确认钱包、工牌、雨伞等随身物品。', requiredMarkers: ['PHONE', 'KEYS'], verification: { mode: 'manual', minConfidence: 0 }, prompt: '检查随身包后点击确认。', successMessage: '随身包已确认。', hint: '根据天气决定是否带伞。' },
      { id: 'leave', title: '完成出门检查', instruction: '确认火源、门锁和灯光。', requiredMarkers: [], verification: { mode: 'manual', minConfidence: 0 }, prompt: '最后确认门锁和火源。', successMessage: '晨间流程完成。', hint: '忘记是否锁门时直接检查门锁。' }
    ]
  }
];

const state = {
  apiBase: new URLSearchParams(location.search).get('api') || 'http://127.0.0.1:28787',
  mock: false,
  tasks: [],
  runs: [],
  activeRun: null,
  notes: [],
  metrics: null,
  events: [],
  loading: false
};

const mock = {
  runs: new Map(),
  notes: [],
  sequence: 1
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function formatTime(value) {
  try { return new Date(value).toLocaleTimeString('zh-CN', { hour12: false }); } catch { return '--'; }
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function setApiStatus(online, mockMode = false) {
  $('#apiStatus').classList.toggle('offline', !online);
  $('#apiStatusText').textContent = online ? '服务已连接' : (mockMode ? '离线 Mock' : '连接失败');
  $('#mockBadge').classList.toggle('hidden', !mockMode);
}

function enableMock(reason) {
  if (state.mock) return;
  state.mock = true;
  setApiStatus(false, true);
  showToast(reason || '服务不可用，已切换 Mock 演示模式');
}

function mockTaskView(templateId) {
  const task = MOCK_TASKS.find((item) => item.id === templateId);
  if (!task) throw new Error('未知任务');
  return {
    id: task.id, title: task.title, category: task.category, description: task.description,
    estimatedSeconds: task.estimatedSeconds, stepCount: task.steps.length
  };
}

function mockCreateRun(templateId) {
  const task = MOCK_TASKS.find((item) => item.id === templateId);
  if (!task) throw new Error('未知任务');
  const createdAt = nowIso();
  const run = {
    id: uid('run'), templateId, status: 'active', currentStepIndex: 0, context: {}, corrections: [],
    steps: task.steps.map((step) => ({ stepId: step.id, status: 'pending', attempts: 0, evidence: [], errorCount: 0 })),
    metrics: { prompts: 1, errors: 0, confirmedSteps: 0, skippedSteps: 0 },
    events: [{ id: uid('evt'), type: 'task.started', payload: { templateId }, at: createdAt }],
    createdAt, updatedAt: createdAt, completedAt: null
  };
  run.steps[0].status = 'active';
  mock.runs.set(run.id, run);
  return mockRunView(run);
}

function mockRunView(run) {
  const task = MOCK_TASKS.find((item) => item.id === run.templateId);
  const currentStep = run.status === 'completed' ? null : task.steps[run.currentStepIndex];
  const currentStepState = run.steps[run.currentStepIndex] || null;
  const completed = run.steps.filter((step) => step.status === 'completed').length;
  return {
    ...structuredClone(run), task: structuredClone(task), currentStep: currentStep ? structuredClone(currentStep) : null,
    currentStepState: currentStepState ? structuredClone(currentStepState) : null,
    progress: { completed, total: run.steps.length, percent: Math.round((completed / run.steps.length) * 100) }
  };
}

function mockAdvance(run) {
  const next = run.currentStepIndex + 1;
  if (next >= run.steps.length) {
    run.status = 'completed';
    run.completedAt = nowIso();
    run.events.push({ id: uid('evt'), type: 'task.completed', payload: { templateId: run.templateId }, at: nowIso() });
  } else {
    run.currentStepIndex = next;
    run.steps[next].status = 'active';
    run.status = 'active';
    run.metrics.prompts += 1;
    run.events.push({ id: uid('evt'), type: 'step.prompted', payload: { stepId: run.steps[next].stepId }, at: nowIso() });
  }
  run.updatedAt = nowIso();
}

function mockObserve(run, body) {
  const task = MOCK_TASKS.find((item) => item.id === run.templateId);
  const step = task.steps[run.currentStepIndex];
  const stepState = run.steps[run.currentStepIndex];
  const markers = Array.isArray(body.markers) ? body.markers : [];
  const confidence = Number(body.confidence || 0);
  const matched = step.requiredMarkers.filter((marker) => markers.includes(marker));
  const missing = step.requiredMarkers.filter((marker) => !markers.includes(marker));
  let verdict = 'verified';
  let reason = 'markers_matched';
  if (step.verification.mode === 'manual') { verdict = 'needs_confirmation'; reason = 'manual_confirmation_required'; }
  else if (missing.length) { verdict = 'needs_confirmation'; reason = 'missing_markers'; }
  else if (confidence < step.verification.minConfidence) { verdict = 'needs_confirmation'; reason = 'low_confidence'; }
  const evidence = { id: uid('evidence'), kind: body.kind || 'vision', payload: body.payload || {}, markers, verdict, confidence, reason, at: nowIso() };
  stepState.attempts += 1;
  stepState.evidence.push(evidence);
  if (verdict === 'verified') {
    stepState.status = 'completed';
    run.metrics.confirmedSteps += 1;
    run.events.push({ id: uid('evt'), type: 'step.completed', payload: { stepId: step.id }, at: nowIso() });
    mockAdvance(run);
  } else {
    run.status = 'needs_confirmation';
    run.events.push({ id: uid('evt'), type: 'step.needs_confirmation', payload: { stepId: step.id, reason }, at: nowIso() });
  }
  run.updatedAt = nowIso();
  return { run: mockRunView(run), result: { verdict, reason, confidence, matchedMarkers: matched, missingMarkers: missing } };
}

function mockConfirm(run) {
  const task = MOCK_TASKS.find((item) => item.id === run.templateId);
  const step = task.steps[run.currentStepIndex];
  const stepState = run.steps[run.currentStepIndex];
  stepState.status = 'completed';
  run.metrics.confirmedSteps += 1;
  run.events.push({ id: uid('evt'), type: 'step.completed', payload: { stepId: step.id, verdict: 'verified' }, at: nowIso() });
  mockAdvance(run);
  return { run: mockRunView(run), result: { verdict: 'verified', reason: 'user_confirmed', confidence: 1 } };
}

async function mockApi(pathname, method = 'GET', body = null) {
  const query = new URLSearchParams(pathname.split('?')[1] || '').get('query') || '';
  pathname = pathname.split('?')[0];
  await new Promise((resolve) => setTimeout(resolve, 40));
  if (pathname === '/api/health') return { status: 'ok', mock: true };
  if (pathname === '/api/tasks') return { tasks: MOCK_TASKS.map(mockTaskView) };
  if (pathname === '/api/runs' && method === 'GET') {
    return { runs: [...mock.runs.values()].map((run) => ({ id: run.id, templateId: run.templateId, status: run.status, currentStepIndex: run.currentStepIndex, progress: { completed: run.steps.filter((step) => step.status === 'completed').length, total: run.steps.length }, createdAt: run.createdAt, updatedAt: run.updatedAt })) };
  }
  if (pathname === '/api/runs' && method === 'POST') return { run: mockCreateRun(body.templateId) };
  const runMatch = pathname.match(/^\/api\/runs\/([^/]+)(?:\/(.+))?$/);
  if (runMatch) {
    const run = mock.runs.get(runMatch[1]);
    if (!run) throw new Error('任务不存在');
    const action = runMatch[2] || '';
    if (!action) return { run: mockRunView(run) };
    if (action === 'observations') return mockObserve(run, body || {});
    if (action === 'confirm') return mockConfirm(run);
    if (action === 'error') {
      run.metrics.errors += 1;
      run.corrections.push({ id: uid('correction'), stepId: run.steps[run.currentStepIndex].stepId, message: body?.message || '操作错误', at: nowIso() });
      run.events.push({ id: uid('evt'), type: 'step.corrected', payload: { message: body?.message || '操作错误' }, at: nowIso() });
      run.updatedAt = nowIso();
      return { run: mockRunView(run) };
    }
    if (action === 'skip') {
      run.steps[run.currentStepIndex].status = 'skipped';
      run.metrics.skippedSteps += 1;
      run.events.push({ id: uid('evt'), type: 'step.skipped', payload: {}, at: nowIso() });
      mockAdvance(run);
      return { run: mockRunView(run) };
    }
    if (action === 'reset') {
      const fresh = mockCreateRun(run.templateId);
      fresh.id = run.id;
      mock.runs.set(run.id, fresh);
      return { run: mockRunView(fresh) };
    }
    if (action === 'events') return { events: run.events };
    if (action === 'vision' || action === 'vision/base64') {
      const task = MOCK_TASKS.find((item) => item.id === run.templateId);
      const step = task.steps[run.currentStepIndex];
      return { ...mockObserve(run, { kind: 'vision', markers: step.requiredMarkers, confidence: 0.97, payload: { mock: true } }), vision: { verdict: 'high', confidence: 0.97, matched_markers: step.requiredMarkers, mock: true } };
    }
  }
  if (pathname === '/api/notes' && method === 'GET') {
    return { notes: mock.notes.filter((note) => !query || note.content.toLowerCase().includes(query.toLowerCase())) };
  }
  if (pathname === '/api/notes' && method === 'POST') {
    const note = { id: uid('note'), runId: body.runId || null, content: body.content, source: body.source || 'manual', createdAt: nowIso() };
    mock.notes.unshift(note);
    return { note };
  }
  if (pathname === '/api/metrics') {
    const runs = [...mock.runs.values()];
    const completed = runs.filter((run) => run.status === 'completed');
    const totalSteps = runs.reduce((sum, run) => sum + run.steps.length, 0);
    const doneSteps = runs.reduce((sum, run) => sum + run.steps.filter((step) => step.status === 'completed').length, 0);
    return { metrics: { totalRuns: runs.length, completedRuns: completed.length, completionRate: runs.length ? Math.round(completed.length / runs.length * 100) : 0, stepAccuracy: totalSteps ? Math.round(doneSteps / totalSteps * 100) : 0, averageDurationSeconds: 0, averagePrompts: 0 } };
  }
  throw new Error('Mock 接口不存在');
}

async function api(pathname, options = {}) {
  const method = options.method || 'GET';
  const body = options.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : null;
  if (state.mock) return mockApi(pathname, method, body);
  try {
    const response = await fetch(`${state.apiBase}${pathname}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || `请求失败 ${response.status}`);
    return data;
  } catch (error) {
    if (pathname === '/api/health') {
      enableMock('后端未启动，已进入 Mock 演示模式');
      return mockApi(pathname, method, body);
    }
    throw error;
  }
}

function renderTasks() {
  $('#taskCount').textContent = state.tasks.length;
  $('#taskList').innerHTML = state.tasks.map((task) => `
    <button class="task-card ${state.activeRun?.templateId === task.id ? 'active' : ''}" data-task-id="${task.id}">
      <div class="task-card-title">${escapeHtml(task.title)}</div>
      <div class="task-card-meta">${task.stepCount || task.steps?.length || 6} 步 · ${escapeHtml(task.category)} · ${Math.round((task.estimatedSeconds || 0) / 60)} 分钟</div>
    </button>`).join('');
}

function renderRuns() {
  $('#runList').innerHTML = state.runs.length ? state.runs.map((run) => `
    <div class="run-item ${state.activeRun?.id === run.id ? 'active' : ''}" data-run-id="${run.id}">
      <div class="run-item-top"><span class="run-item-id">${run.id.slice(-6)}</span><span>${escapeHtml(run.status)}</span></div>
      <div>${escapeHtml(run.templateId)} · ${run.progress.completed}/${run.progress.total}</div>
    </div>`).join('') : '<div class="event-detail">还没有任务记录</div>';
}

function renderMetrics() {
  const metrics = state.metrics || {};
  $('#metricCompletion').innerHTML = `${metrics.completionRate ?? '--'}<small>%</small>`;
  $('#metricAccuracy').innerHTML = `${metrics.stepAccuracy ?? '--'}<small>%</small>`;
  $('#metricDuration').innerHTML = `${metrics.averageDurationSeconds ?? '--'}<small>s</small>`;
  $('#metricPrompts').innerHTML = `${metrics.averagePrompts ?? '--'}<small>次</small>`;
  $('#metricRuns').textContent = `${metrics.totalRuns || 0} runs / ${metrics.completedRuns || 0} completed`;
  $('#metricSteps').textContent = `${metrics.completedSteps || 0} completed / ${metrics.totalSteps || 0} total`;
}

function renderStage() {
  const run = state.activeRun;
  if (!run) {
    $('#stageTitle').textContent = '选择一个任务开始';
    $('#stageStatus').textContent = 'IDLE';
    $('#a2uiKicker').textContent = 'TASKLENS READY';
    $('#a2uiTitle').textContent = '让现实任务变得可完成';
    $('#a2uiInstruction').textContent = '从左侧选择任务，眼镜会识别当前步骤、给出 A2UI 操作卡，并在你完成后验证。';
    $('#a2uiProgress span').style.width = '0%';
    $('#a2uiStep').textContent = 'STEP --';
    $('#a2uiConfidence').textContent = 'CONFIDENCE --';
    $('#confirmBtn').disabled = true;
    return;
  }
  const step = run.currentStep;
  $('#stageTitle').textContent = run.task.title;
  $('#stageStatus').textContent = run.status.toUpperCase();
  $('#a2uiKicker').textContent = `${run.task.title} / ${run.status}`;
  $('#a2uiTitle').textContent = step ? step.title : '任务完成';
  $('#a2uiInstruction').textContent = step ? step.instruction : '所有步骤已完成，证据链和记事本已保存。';
  $('#a2uiProgress span').style.width = `${run.progress.percent}%`;
  $('#a2uiStep').textContent = `STEP ${run.progress.completed + (run.status === 'completed' ? 0 : 1)} / ${run.progress.total}`;
  const lastEvidence = run.currentStepState?.evidence?.at(-1);
  $('#a2uiConfidence').textContent = `CONFIDENCE ${lastEvidence ? Math.round(lastEvidence.confidence * 100) + '%' : '--'}`;
  $('#confirmBtn').disabled = run.status === 'completed';
}

function renderEvents() {
  const events = state.events.length ? state.events : (state.activeRun?.events || []).slice(-12).reverse();
  $('#eventList').innerHTML = events.length ? events.slice(0, 30).map((event) => `
    <div class="event-item">
      <span class="event-time">${formatTime(event.at || event.createdAt)}</span>
      <div class="event-type">${escapeHtml(event.type)}</div>
      <div class="event-detail">${escapeHtml(JSON.stringify(event.payload || {})).slice(0, 260)}</div>
    </div>`).join('') : '<div class="event-detail">等待任务事件…</div>';

  const chips = (state.activeRun?.events || []).slice(-6).reverse();
  $('#evidenceStrip').innerHTML = chips.map((event) => {
    const ok = /completed|verified/.test(event.type);
    const warn = /needs_confirmation|corrected|skipped/.test(event.type);
    return `<span class="evidence-chip ${ok ? 'ok' : warn ? 'warn' : ''}">${escapeHtml(event.type)}</span>`;
  }).join('');
}

function extractTodos(notes) {
  const todos = [];
  for (const note of notes) {
    for (const line of note.content.split(/\r?\n/)) {
      if (/^(todo:|待办\s*[:：]|\[\s\]\s*|-\s*\[\s*\]\s*)/i.test(line.trim())) {
        todos.push(line.trim().replace(/^(todo:|待办\s*[:：]|\[\s\]\s*|-\s*\[\s*\]\s*)/i, '').trim());
      }
    }
  }
  return todos;
}

function renderNotes() {
  $('#noteList').innerHTML = state.notes.length ? state.notes.map((note) => `
    <div class="note-item">
      <div class="note-source">${escapeHtml(note.source)} · ${formatTime(note.createdAt)}</div>
      <div class="note-content">${escapeHtml(note.content)}</div>
    </div>`).join('') : '<div class="event-detail">还没有记事</div>';
  $('#todoList').innerHTML = extractTodos(state.notes).map((todo) => `<span class="todo-chip">✓ ${escapeHtml(todo)}</span>`).join('');
}

function renderAll() {
  renderTasks();
  renderRuns();
  renderMetrics();
  renderStage();
  renderEvents();
  renderNotes();
}

async function refreshAll() {
  const [tasks, runs, metrics, notes] = await Promise.all([
    api('/api/tasks'), api('/api/runs'), api('/api/metrics'), api('/api/notes')
  ]);
  state.tasks = tasks.tasks || [];
  state.runs = runs.runs || [];
  state.metrics = metrics.metrics || null;
  state.notes = notes.notes || [];
  if (!state.activeRun && state.runs.length) {
    await loadRun(state.runs[0].id);
  }
  renderAll();
}

async function loadRun(id) {
  const [{ run }, events] = await Promise.all([api(`/api/runs/${id}`), api(`/api/runs/${id}/events`)]);
  state.activeRun = run;
  state.events = events.events || [];
  renderAll();
}

async function startTask(templateId) {
  const data = await api('/api/runs', { method: 'POST', body: { templateId } });
  state.activeRun = data.run;
  await refreshAll();
  await loadRun(data.run.id);
  showToast(`已开始：${data.run.task.title}`);
  return data.run;
}

async function observeCurrent(confidence = 0.96) {
  if (!state.activeRun?.currentStep) return;
  const data = await api(`/api/runs/${state.activeRun.id}/observations`, {
    method: 'POST',
    body: { kind: 'simulation', markers: state.activeRun.currentStep.requiredMarkers, confidence, payload: { source: 'web-demo' } }
  });
  state.activeRun = data.run;
  await loadRun(data.run.id);
  return data;
}

async function confirmStep() {
  if (!state.activeRun) return;
  const data = await api(`/api/runs/${state.activeRun.id}/confirm`, { method: 'POST', body: { source: 'web-demo' } });
  state.activeRun = data.run;
  await loadRun(data.run.id);
  return data;
}

async function reportError(message = '用户在演示台报告操作错误') {
  if (!state.activeRun) return;
  const data = await api(`/api/runs/${state.activeRun.id}/error`, { method: 'POST', body: { message } });
  state.activeRun = data.run;
  await loadRun(data.run.id);
  showToast('已记录纠错，当前步骤保持激活');
  return data;
}

async function skipStep() {
  if (!state.activeRun) return;
  const data = await api(`/api/runs/${state.activeRun.id}/skip`, { method: 'POST' });
  state.activeRun = data.run;
  await loadRun(data.run.id);
  return data;
}

async function resetTask() {
  if (!state.activeRun) return;
  const data = await api(`/api/runs/${state.activeRun.id}/reset`, { method: 'POST' });
  state.activeRun = data.run;
  await loadRun(data.run.id);
  return data;
}

async function uploadVision(file) {
  if (!state.activeRun || !file) return;
  if (state.mock) {
    const data = await mockApi(`/api/runs/${state.activeRun.id}/vision`, 'POST', {});
    state.activeRun = data.run;
    await loadRun(data.run.id);
    showToast('Mock 视觉验证完成');
    return data;
  }
  const form = new FormData();
  form.append('image', file);
  form.append('expected_markers', (state.activeRun.currentStep?.requiredMarkers || []).join(','));
  const response = await fetch(`${state.apiBase}/api/runs/${state.activeRun.id}/vision`, { method: 'POST', body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || '视觉验证失败');
  state.activeRun = data.run;
  await loadRun(data.run.id);
  showToast(`视觉验证：${data.vision.verdict} / ${Math.round(data.vision.confidence * 100)}%`);
  return data;
}

async function saveNote(content, source = 'manual') {
  const data = await api('/api/notes', { method: 'POST', body: { content, runId: state.activeRun?.id, source } });
  state.notes.unshift(data.note);
  renderNotes();
  return data.note;
}

async function searchNotes(query) {
  const data = await api(`/api/notes?query=${encodeURIComponent(query)}`);
  state.notes = data.notes || [];
  renderNotes();
}

async function handleVoice(text) {
  if (/确认|完成|下一步/.test(text)) return confirmStep();
  if (/跳过/.test(text)) return skipStep();
  if (/错|不对|装反/.test(text)) return reportError(text);
  await saveNote(text, 'voice');
  showToast('已保存语音记事');
}

function connectSSE() {
  if (state.mock) return;
  const source = new EventSource(`${state.apiBase}/api/events`);
  source.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === 'run.updated' && payload.run?.id === state.activeRun?.id) {
        state.activeRun = payload.run;
        renderAll();
      }
      if (payload.type === 'note.created') {
        state.notes.unshift(payload.note);
        renderNotes();
      }
    } catch { /* ignore malformed frames */ }
  };
  source.onerror = () => { /* polling/refresh remains available */ };
}

async function init() {
  try {
    const health = await api('/api/health');
    setApiStatus(true, false);
  } catch {
    enableMock();
  }
  await refreshAll();
  connectSSE();
}

function bindEvents() {
  document.addEventListener('click', async (event) => {
    const task = event.target.closest('[data-task-id]');
    if (task) { await startTask(task.dataset.taskId); return; }
    const run = event.target.closest('[data-run-id]');
    if (run) { await loadRun(run.dataset.runId); return; }
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      $$('.tab').forEach((item) => item.classList.toggle('active', item === tab));
      $('#evidenceTab').classList.toggle('hidden', tab.dataset.tab !== 'evidence');
      $('#notesTab').classList.toggle('hidden', tab.dataset.tab !== 'notes');
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    try {
      if (action === 'refresh') await refreshAll();
      if (action === 'demo') await window.TaskLensDemo.run();
      if (action === 'confirm') await confirmStep();
      if (action === 'observe') await observeCurrent();
      if (action === 'error') await reportError();
      if (action === 'inject-error') await reportError('演示注入：层板装反');
      if (action === 'skip') await skipStep();
      if (action === 'reset') await resetTask();
      if (action === 'voice') await handleVoice($('#voiceInput').value.trim());
      if (action === 'add-note') {
        const content = prompt('输入记事内容：', '待办：准备 Rokid 真机演示');
        if (content) await saveNote(content, 'manual');
      }
      if (action === 'search-notes') await searchNotes($('#noteSearch').value.trim());
      if (action === 'clear-log') { state.events = []; renderEvents(); }
    } catch (error) {
      showToast(error.message || '操作失败');
    }
  });

  $('#visionUpload').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { await uploadVision(file); } catch (error) { showToast(error.message); }
    event.target.value = '';
  });

  $('#voiceInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') handleVoice(event.target.value.trim());
  });
}

window.TaskLens = {
  getState: () => state,
  startTask, loadRun, observeCurrent, confirmStep, reportError, skipStep, resetTask,
  saveNote, refreshAll, uploadVision, handleVoice,
  enableMock
};

bindEvents();
init();
