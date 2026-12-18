# 星愿圣诞 · Luminous Particle Christmas Tree

一个面向平板展示的 3D 全粒子圣诞树特效网页。场景基于 Three.js 与自定义 GLSL 着色器构建，使用 HDR `UnrealBloomPass` 辉光后处理与 Web Audio 实时合成音乐，所有画面与声音均由代码生成，不依赖远程图片、模型或音频资源。

## 体验亮点

- **60,000+ GPU 粒子场景**：8 层垂坠松枝树体、双螺旋流光丝带、宝石挂饰与星芒灯串、立体水晶树顶星、粒子礼盒、冰霜星河雪地与环绕星尘。
- **三种氛围切换**：晴天（钻石尘日光）、下雪（瑞雪纷飞）、黑夜（极光星夜），天空、天气、灯光与粒子色彩平滑过渡。
- **平板触控交互**：拖动旋转（带阻尼惯性与自动缓慢自转）、双指缩放、点击绽放 3D 粒子烟花与冲击波；右上角可切换纯净画框模式。
- **内置背景音乐**：Web Audio API 实时合成 4 首圣诞曲目（We Wish You a Merry Christmas、Silent Night、Jingle Bells、Carol of the Bells），带实时频谱可视化，树体与极光随音乐律动。

## 技术栈

- TypeScript + Vite 6
- Three.js + 自定义 GLSL 着色器 + `UnrealBloomPass`
- Web Audio API

## 本地运行

```bash
npm install
npm run dev
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

构建产物位于 `dist/`。

## 部署

推送到 `main` 分支会触发 `.github/workflows/deploy.yml`，自动构建并部署到 GitHub Pages：

- https://ahjsrhj.github.io/chiikawa-christmas-tree/
- http://imrhj.cn/chiikawa-christmas-tree/
