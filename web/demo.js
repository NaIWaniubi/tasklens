const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

window.TaskLensDemo = {
  async run() {
    const api = window.TaskLens;
    if (!api) throw new Error('TaskLens 尚未初始化');
    const run = await api.startTask('bookshelf');
    await wait(900);

    for (let index = 0; index < 5; index += 1) {
      await api.observeCurrent(0.96);
      await wait(650);
      if (index === 1) {
        await api.reportError('演示注入：左侧板装反，系统已纠正');
        await wait(900);
      }
    }

    await api.confirmStep();
    await wait(500);
    await api.saveNote('书架组装完成，证据链已保存。\n待办：把二维码标记贴回收纳盒', 'demo');
    await api.refreshAll();
    return run;
  }
};
