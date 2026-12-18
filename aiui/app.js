export default {
  onLaunch: function () {
    console.log('TaskLens AIUI launched')
  },
  onShow: function () {
    console.log('TaskLens AIUI shown')
  },
  onHide: function () {
    console.log('TaskLens AIUI hidden')
  },
  globalData: {
    // 真机调试时把这里改成电脑的局域网 IP 或已部署的 HTTPS 服务地址。
    apiBase: 'http://127.0.0.1:28787',
    hasLogin: false
  }
}
