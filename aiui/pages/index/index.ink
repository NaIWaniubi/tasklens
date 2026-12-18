<script type="application/json" def>
{
  "schema": {
    "data": {
      "tasks": "array",
      "run": "object",
      "a2uiCommands": "string",
      "statusText": "string",
      "confidenceText": "string",
      "progressText": "string",
      "noteText": "string",
      "notes": "array",
      "logText": "string",
      "loading": "boolean",
      "errorText": "string"
    }
  }
}
</script>

<script setup>
const API_BASE = () => getApp().globalData.apiBase

function toArrayBuffer(data) {
  if (data instanceof ArrayBuffer) return data
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  }
  return data
}

export default {
  data: {
    tasks: [],
    run: null,
    a2uiCommands: '',
    statusText: '准备就绪',
    confidenceText: '--',
    progressText: '0 / 6',
    noteText: '',
    notes: [],
    logText: '',
    loading: false,
    errorText: ''
  },

  async onLoad() {
    this.cameraContext = null
    this.recognition = null
    this.appendLog('TaskLens 正在启动')
    await this.loadTasks()
    const savedRunId = wx.getStorageSync('tasklens.activeRunId')
    if (savedRunId) {
      try {
        await this.refreshRun(savedRunId)
      } catch (error) {
        wx.removeStorageSync('tasklens.activeRunId')
      }
    }
  },

  onUnload() {
    if (this.recognition) {
      try { this.recognition.abort() } catch (error) {}
      this.recognition = null
    }
  },

  onVoiceWakeup(event) {
    const keyword = event && event.keyword ? event.keyword : ''
    this.appendLog(`语音唤醒：${keyword || '乐奇'}`)
    if (this.data.run && this.data.run.currentStep) {
      this.speak(this.data.run.currentStep.prompt)
    } else {
      this.speak('请先选择一个任务。')
    }
  },

  onKeyUp(event) {
    if (!event) return
    if (event.code === 'Enter') {
      this.confirmStep()
    }
    if (event.code === 'GlobalHook') {
      this.startListening()
    }
  },

  setError(error) {
    this.setData({ errorText: error && error.message ? error.message : String(error) })
  },

  appendLog(message) {
    const time = new Date().toLocaleTimeString()
    this.setData({ logText: `${this.data.logText}\n[${time}] ${message}`.slice(-4000) })
  },

  async api(path, options = {}) {
    const response = await fetch(`${API_BASE()}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    })
    const text = await response.text()
    let data
    try { data = text ? JSON.parse(text) : {} } catch (error) { data = { raw: text } }
    if (!response.ok) {
      throw new Error(data.error && data.error.message ? data.error.message : `请求失败 ${response.status}`)
    }
    return data
  },

  async loadTasks() {
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api('/api/tasks')
      this.setData({ tasks: data.tasks || [] })
      this.appendLog(`已加载 ${data.tasks.length} 个任务模板`)
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async startTask(event) {
    const templateId = event.currentTarget.dataset.id
    if (!templateId) return
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api('/api/runs', {
        method: 'POST',
        body: JSON.stringify({ templateId })
      })
      wx.setStorageSync('tasklens.activeRunId', data.run.id)
      this.applyRun(data.run)
      this.speak(`开始任务：${data.run.task.title}。${data.run.currentStep.prompt}`)
      this.appendLog(`开始任务 ${templateId}`)
      await this.refreshNotes()
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async refreshRun(runId) {
    const id = runId || (this.data.run && this.data.run.id)
    if (!id) return
    const data = await this.api(`/api/runs/${id}`)
    this.applyRun(data.run)
  },

  applyRun(run) {
    const step = run.currentStep
    const statusMap = {
      active: '进行中',
      needs_confirmation: '等待确认',
      completed: '已完成'
    }
    this.setData({
      run,
      statusText: statusMap[run.status] || run.status,
      confidenceText: step && step.verification ? `${Math.round((step.verification.minConfidence || 0) * 100)}% 阈值` : '--',
      progressText: `${run.progress.completed} / ${run.progress.total}`,
      a2uiCommands: this.buildA2UI(run)
    })
  },

  buildA2UI(run) {
    const step = run.currentStep || { title: '任务完成', instruction: '所有步骤已完成。', prompt: '干得漂亮。' }
    const commands = [
      { type: 'createSurface', surfaceId: 'tasklens-surface', containerId: 'root' },
      {
        version: 'v0.9',
        updateDataModel: {
          surfaceId: 'tasklens-surface',
          path: '/',
          value: {
            title: run.task.title,
            stepTitle: step.title,
            instruction: step.instruction,
            prompt: step.prompt,
            progress: `${run.progress.completed}/${run.progress.total}`,
            status: run.status
          }
        }
      },
      {
        type: 'updateComponents',
        surfaceId: 'tasklens-surface',
        components: [
          {
            id: 'root',
            type: 'view',
            props: { style: 'display:flex;flex-direction:column;width:100%;background-color:#050806;color:#40FF5E;padding:20px;box-sizing:border-box;' },
            children: ['title', 'step', 'instruction', 'progress', 'hint']
          },
          {
            id: 'title',
            type: 'text',
            props: { style: 'font-size:20px;font-weight:700;color:#40FF5E;margin-bottom:12px;' },
            text: run.task.title
          },
          {
            id: 'step',
            type: 'text',
            props: { style: 'font-size:28px;font-weight:700;color:#FFFFFF;margin-bottom:8px;' },
            text: step.title
          },
          {
            id: 'instruction',
            type: 'text',
            props: { style: 'font-size:18px;color:#D7FFE0;line-height:26px;margin-bottom:12px;' },
            text: step.instruction
          },
          {
            id: 'progress',
            type: 'text',
            props: { style: 'font-size:16px;color:#40FF5E;margin-bottom:8px;' },
            text: `进度 ${run.progress.completed}/${run.progress.total} · ${run.status}`
          },
          {
            id: 'hint',
            type: 'text',
            props: { style: 'font-size:14px;color:#9DB5A3;line-height:20px;' },
            text: step.hint || ''
          }
        ]
      }
    ]
    return JSON.stringify(commands)
  },

  async observeMock() {
    if (!this.data.run || !this.data.run.currentStep) return
    const markers = this.data.run.currentStep.requiredMarkers
    await this.submitObservation(markers, 0.96, 'mock')
  },

  async submitObservation(markers, confidence, source) {
    if (!this.data.run) return
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api(`/api/runs/${this.data.run.id}/observations`, {
        method: 'POST',
        body: JSON.stringify({ kind: source === 'mock' ? 'simulation' : 'vision', markers, confidence, payload: { source } })
      })
      this.applyRun(data.run)
      this.setData({ confidenceText: `${Math.round(data.result.confidence * 100)}%` })
      this.appendLog(`观察结果：${data.result.verdict} / ${data.result.reason}`)
      if (data.result.verdict === 'verified' && this.data.run.currentStep) {
        this.speak(this.data.run.currentStep.prompt)
      }
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async confirmStep() {
    if (!this.data.run) return
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api(`/api/runs/${this.data.run.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ source: 'glasses-button' })
      })
      this.applyRun(data.run)
      this.appendLog('用户确认当前步骤')
      if (this.data.run.currentStep) this.speak(this.data.run.currentStep.prompt)
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async reportError() {
    if (!this.data.run) return
    const message = '用户在眼镜端报告操作错误'
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api(`/api/runs/${this.data.run.id}/error`, {
        method: 'POST',
        body: JSON.stringify({ message })
      })
      this.applyRun(data.run)
      this.speak('没关系，我们回到当前步骤。你可以重试，或让我换一种方式说明。')
      this.appendLog('已记录纠错')
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async skipStep() {
    if (!this.data.run) return
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api(`/api/runs/${this.data.run.id}/skip`, { method: 'POST' })
      this.applyRun(data.run)
      this.appendLog('已跳过当前步骤')
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  async resetTask() {
    if (!this.data.run) return
    this.setData({ loading: true, errorText: '' })
    try {
      const data = await this.api(`/api/runs/${this.data.run.id}/reset`, { method: 'POST' })
      this.applyRun(data.run)
      this.appendLog('任务已重置')
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  ensureCamera() {
    if (this.cameraContext && this.cameraContext.takePhoto) return this.cameraContext
    this.cameraContext = wx.media.createCameraContext()
    return this.cameraContext
  },

  async capturePhoto() {
    if (!this.data.run || !this.data.run.currentStep) return
    this.setData({ loading: true, errorText: '' })
    try {
      const camera = this.ensureCamera()
      const photo = await camera.takePhoto({ quality: 'high' })
      const base64 = wx.arrayBufferToBase64(toArrayBuffer(photo.data))
      const data = await this.api(`/api/runs/${this.data.run.id}/vision/base64`, {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: photo.mimeType || 'image/jpeg',
          expected_markers: this.data.run.currentStep.requiredMarkers.join(',')
        })
      })
      this.applyRun(data.run)
      this.setData({ confidenceText: `${Math.round(data.vision.confidence * 100)}%` })
      this.appendLog(`拍照验证：${data.vision.verdict} / ${data.vision.matched_markers.join(',')}`)
      if (data.vision.needs_confirmation) this.speak('我还需要你确认一下当前对象或步骤。')
    } catch (error) {
      this.setError(error)
    } finally {
      this.setData({ loading: false })
    }
  },

  startListening() {
    if (typeof SpeechRecognition === 'undefined') {
      this.speak('当前环境不支持语音识别。')
      return
    }
    if (this.recognition) {
      try { this.recognition.abort() } catch (error) {}
    }
    const recognition = new SpeechRecognition()
    recognition.lang = 'zh-CN'
    recognition.continuous = false
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const text = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : ''
      this.handleVoiceText(text)
    }
    recognition.onerror = (event) => {
      this.appendLog(`语音识别错误：${event.error || 'unknown'}`)
    }
    recognition.onend = () => { this.recognition = null }
    this.recognition = recognition
    recognition.start()
    this.appendLog('正在聆听')
  },

  async handleVoiceText(text) {
    if (!text) return
    this.appendLog(`语音：${text}`)
    if (/确认|完成|下一步/.test(text)) {
      await this.confirmStep()
      return
    }
    if (/跳过/.test(text)) {
      await this.skipStep()
      return
    }
    if (/错|不对|装反/.test(text)) {
      await this.reportError()
      return
    }
    await this.saveNote(text, 'voice')
    this.speak('已经记下来了。')
  },

  onNoteInput(event) {
    this.setData({ noteText: event.detail.value })
  },

  async saveNote(content, source = 'manual') {
    const text = String(content || this.data.noteText || '').trim()
    if (!text) return
    const data = await this.api('/api/notes', {
      method: 'POST',
      body: JSON.stringify({ content: text, runId: this.data.run && this.data.run.id, source })
    })
    this.setData({ noteText: '', notes: [data.note, ...this.data.notes] })
    this.appendLog('已保存记事')
  },

  async refreshNotes() {
    const data = await this.api('/api/notes')
    this.setData({ notes: data.notes || [] })
  },

  speak(text) {
    if (!text) return
    try {
      if (wx && wx.speech && wx.speech.playTTS) {
        try {
          wx.speech.playTTS(text)
          return
        } catch (error) {
          wx.speech.playTTS({ text })
          return
        }
      }
    } catch (error) {}
    try {
      if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = 'zh-CN'
        speechSynthesis.speak(utterance)
      }
    } catch (error) {}
  }
}
</script>

<page>
  <view class="page">
    <view class="header">
      <view>
        <text class="eyebrow">TASKLENS / AIUI</text>
        <text class="title">现实任务副驾驶</text>
      </view>
      <text class="status">{{ statusText }}</text>
    </view>

    <scroll-view class="content" scroll-y>
      <view class="section">
        <text class="section-title">选择任务</text>
        <view class="task-row">
          <button class="task-button" wx:for="{{ tasks }}" wx:key="id" data-id="{{ item.id }}" bindtap="startTask">{{ item.title }}</button>
        </view>
      </view>

      <view class="section a2ui-section" wx:if="{{ run }}">
        <a2ui id="tasklens-surface" commands="{{ a2uiCommands }}" />
        <view class="meta-row">
          <text>置信度 {{ confidenceText }}</text>
          <text>进度 {{ progressText }}</text>
        </view>
      </view>

      <view class="section" wx:if="{{ run }}">
        <text class="section-title">操作</text>
        <view class="action-grid">
          <button class="primary" bindtap="confirmStep">确认完成</button>
          <button bindtap="capturePhoto">拍照验证</button>
          <button bindtap="observeMock">模拟观察</button>
          <button bindtap="startListening">语音指令</button>
          <button class="danger" bindtap="reportError">我操作错了</button>
          <button bindtap="skipStep">跳过</button>
          <button bindtap="resetTask">重置任务</button>
        </view>
      </view>

      <view class="section">
        <text class="section-title">记事本</text>
        <view class="note-input-row">
          <input class="note-input" placeholder="说一句或输入要记住的事…" value="{{ noteText }}" bindinput="onNoteInput" />
          <button bindtap="saveNote">保存</button>
        </view>
        <view class="note-list">
          <view class="note-item" wx:for="{{ notes }}" wx:key="id">
            <text class="note-source">{{ item.source }}</text>
            <text class="note-content">{{ item.content }}</text>
          </view>
        </view>
      </view>

      <view class="section">
        <text class="section-title">运行日志</text>
        <text class="log">{{ logText }}</text>
      </view>

      <text class="error" wx:if="{{ errorText }}">{{ errorText }}</text>
      <text class="loading" wx:if="{{ loading }}">处理中…</text>
    </scroll-view>
  </view>
</page>

<style>
.page {
  min-height: 100vh;
  background: #050806;
  color: #e8fff0;
  font-family: sans-serif;
}
.header {
  padding: 28px 24px 18px;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #173121;
}
.eyebrow { color: #40ff5e; font-size: 12px; letter-spacing: 2px; }
.title { display: block; color: #ffffff; font-size: 26px; font-weight: 700; margin-top: 6px; }
.status { color: #40ff5e; font-size: 14px; border: 1px solid #40ff5e66; border-radius: 999px; padding: 6px 12px; }
.content { height: calc(100vh - 96px); }
.section { margin: 16px; padding: 18px; background: #0b120d; border: 1px solid #1c3524; border-radius: 18px; }
.section-title { display: block; color: #40ff5e; font-size: 15px; font-weight: 700; margin-bottom: 14px; }
.task-row, .action-grid { display: flex; flex-direction: row; flex-wrap: wrap; gap: 10px; }
.task-button, button { color: #dfffe7; background: #102418; border: 1px solid #285438; border-radius: 12px; font-size: 14px; padding: 10px 14px; }
button.primary { background: #40ff5e; color: #041007; border-color: #40ff5e; font-weight: 700; }
button.danger { color: #ff8f8f; border-color: #663333; background: #261212; }
.a2ui-section { padding: 10px; }
.meta-row { display: flex; flex-direction: row; justify-content: space-between; color: #9db5a3; font-size: 13px; padding: 10px 8px 2px; }
.note-input-row { display: flex; flex-direction: row; gap: 8px; }
.note-input { flex: 1; color: #ffffff; background: #050806; border: 1px solid #285438; border-radius: 12px; padding: 10px; font-size: 14px; }
.note-item { padding: 10px 0; border-bottom: 1px solid #173121; }
.note-source { color: #40ff5e; font-size: 11px; margin-right: 8px; }
.note-content { color: #d7ffe0; font-size: 14px; }
.log { color: #8fa698; font-size: 11px; line-height: 17px; white-space: pre-wrap; }
.error { display: block; margin: 16px; color: #ff8f8f; font-size: 14px; }
.loading { display: block; margin: 16px; color: #40ff5e; font-size: 14px; }
</style>
