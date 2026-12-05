# Noel Lumière · 手势控制 3D 圣诞树与冬日记忆画廊（二次开发增强版）

> **致谢与开源声明**：本项目基于 [Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo) 进行深度二次开发，完整保留原项目 [MIT License](./LICENSE)（Copyright (c) 2025 Pan Wang）。

纯前端、零构建工具的 3D 粒子圣诞树与拍立得记忆画廊，可直接部署到 **GitHub Pages** 或 **Vercel**。

---

## 核心特性（相对原版的深度增强）

- **3 套圣诞美学主题平滑切换**：经典暖金圣诞（默认）、纯净翡翠极光冰雪（无紫调）、绯红壁炉圣诞，采用 `ACESFilmicToneMapping` + 分层克制 Bloom + 电影暗角。
- **4 种 3D 粒子雕塑形态无缝形变**：`🎄 圣诞树` / `💖 立体星光爱心` / `❄️ 3D 六芒冰晶雪花` / `🌌 璀璨星云`，统一采用闭式阻尼弹簧与螺旋漩涡轨迹。
- **电影级冬夜空间氛围**：Shader 流动极光/暖金夜空天幕与远山松林地平线、柔和雪丘舞台与 12 个丝带圣诞礼盒、贯穿树身的 2.8 圈金色流光丝带与树芯体积光晕。
- **更稳健的按需摄像头与手势系统**：
  - 首屏绝不自动抢占摄像头，关闭/离开页面彻底 `track.stop()` 灭灯；
  - 多镜像并发拉取 MediaPipe 模型 + `GPU → CPU` 自动降级 + 多摄像头切换 + 分类错误提示与一键重试；
  - 25Hz 节流推理 + `OneEuroFilter2D` 滤波 + 迟滞驻留防抖状态机 + 21 关节点骨架与蓄力环 HUD；
  - 完整键鼠平权：支持直接点击任意 3D 拍立得放大并编辑配文（`localStorage` 持久化）。
- **许愿流星 & 零后端专属贺卡分享**：输入心愿发射流星点亮树顶星并爆发全树光浪；点击「送 TA」生成带 `#to=...&msg=...&from=...` 的专属链接，接收方打开即呈现拆礼信封开场仪式。
- **3D 魔法星尘拖尾 & 内置多曲目点唱机**：鼠标与手势在 3D 空间留下星尘拖尾并激起金粉与星铃；内置 MP3 直通干净音质播放与 4 首 Web Audio 多声部圣诞合成曲，支持自定义导入本地 MP3。
- **确定性 60fps 导片契约**：支持 `?render=1&theme=noel-gold&duration=16` 暴露 `window.renderAt(t)` 与 `window.__ready`，并支持浏览器内一键保存高清 PNG 海报与录制 10 秒短片。

---

## 本地运行

由于浏览器安全策略限制摄像头与 ES Modules 必须在 `localhost` 或 `HTTPS` 下运行，请勿直接双击 `index.html`：

```bash
python -m http.server 8000
# 浏览器打开 http://localhost:8000
```

---

## 一键部署到 GitHub Pages

项目已内置 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)：

1. 将本仓库推送到你自己的 GitHub 仓库（`main` 分支）；
2. 打开仓库页面进入 **Settings → Pages**；
3. 在 **Build and deployment → Source** 下拉框选择 **GitHub Actions**；
4. 稍等约 30 秒，Actions 跑完即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问（自动自带 HTTPS，手机与电脑均可正常开启摄像头）。

---

## 致谢与版权声明

- **二次开发来源**：本项目基于 [Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo) 进行深度二次开发，完整保留原项目 [MIT License](./LICENSE)（Copyright (c) 2025 Pan Wang）。
- **渲染与视觉识别引擎**：[Three.js](https://threejs.org/)、[Google MediaPipe Tasks Vision](https://developers.google.com/mediapipe)。
- **⚠️ 内置背景音乐版权提醒**：仓库中 `assets/audio/` 目录附带的 MP3 音频仅用于个人学习、节日氛围演示与非商业自用，版权归原词曲作者及唱片公司所有。请勿用于任何商业用途或二次分发；如涉及版权方要求，请及时删除替换（移除 MP3 后项目会自动无缝回退至内置 4 首零版权纯代码合成圣诞音乐，亦支持访客点击 `+BGM` 导入本地音频）。
