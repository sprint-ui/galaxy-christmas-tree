# 🎄 星河圣诞树 · Galaxy Christmas Tree

用手势操控的 3D 粒子圣诞树。几万颗星尘被一条螺旋光带画成圣诞树，张开手掌它就炸成一条旋转的银河，握拳再聚回来。纯前端，一个网页就能跑。

**在线体验 → https://sprint-ui.github.io/galaxy-christmas-tree/**（电脑用 Chrome，手机用 Safari / Chrome，允许摄像头）

![圣诞树](docs/tree.jpg)

| 张开手掌：炸成旋转星河 | 比心：粉色爱心 | 比耶：星尘写祝福 |
|---|---|---|
| ![星河](docs/galaxy.jpg) | ![爱心](docs/heart.jpg) | ![祝福](docs/text.jpg) |

## 玩法

打开页面 → 点「点亮星河」→ 允许摄像头。默认只认**右手**，左手可以拿手机录屏。

| 手势 | 效果 |
|---|---|
| ✊ 握拳 | 星尘聚成圣诞树 |
| 🖐 张开手掌 | 树炸开，卷进旋转的星河，照片和礼物盒一起转，流星雨划过。手掌正对镜头时星河慢慢转；拧手腕、手在空中画圈、手掌往左右侧过去，星河就跟着手转；甩一下松开还会带着惯性转 |
| 🤏 捏合 | 食指指着哪张照片，捏一下那张就飞到眼前；手一张开，照片放回星河 |
| ☝️ 只伸食指 | 魔法棒光标：指尖拖出金色星尘，指到的照片会亮起来、套上金框 |
| ✌️ 比耶 | 星尘写出祝福 |
| 🫰 比心 | 拇指食指交叉（韩式比心）→ 粉色爱心 + 爱心烟花 |
| 👍 点赞 | 放烟花 |

没有摄像头也能玩：`1`–`5` 切换形态，`P` 看照片，鼠标点照片直接看那张，`H` 隐藏界面（录屏用），`M` 音乐，鼠标拖动旋转、滚轮缩放、双击放烟花。

**手机也能玩**：手指拖动旋转、双指捏合缩放、点一下放烟花（点在照片上就看那张），底部一排按钮切换聚树 / 星河 / 照片 / 祝福 / 爱心 / 烟花。开了前置摄像头也能用右手手势；右下手势小窗点一下可以收起。微信里打不开摄像头，点右上角 ··· 用浏览器打开就行。

左下「⚙ 定制」可以改标题、送给谁、祝福语、五种配色、粒子密度，还能上传最多 10 张自己的照片（只存在你自己的浏览器里）。

## 本地运行

摄像头只在 `https` 或 `localhost` 下可用，所以不能直接双击 `index.html`。

```bash
python3 serve.py
```

Mac 上也可以双击 `启动圣诞树.command`。更多说明见 [使用说明.md](使用说明.md)。

## 隐私

摄像头画面只在你的浏览器里用 MediaPipe 识别手部关键点，不上传、不录制；右下角小窗只画手的骨架，不显示画面。照片和设置存在浏览器本地（IndexedDB / localStorage）。

## 技术

- [three.js](https://threejs.org/) r187：自定义着色器粒子、多形态变形、UnrealBloom 泛光
- [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)：手部 21 个关键点，本地 GPU 推理
- WebAudio 现场合成八音盒版《Jingle Bells》（公版曲子）
- 所有依赖都放在 `lib/`，断网也能跑，不需要构建

## 许可

代码用 [MIT](LICENSE) 许可。第三方组件的许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

---

**English**: A hand-gesture-controlled 3D particle Christmas tree built with three.js and MediaPipe. Open palm explodes the tree into a spinning galaxy, fist gathers it back, pinch grabs a photo, finger-heart turns it into a heart. Runs fully in the browser on desktop and mobile (touch controls + mode buttons), no build step, no upload. Try it at https://sprint-ui.github.io/galaxy-christmas-tree/ or run `python3 serve.py` locally. MIT licensed.
