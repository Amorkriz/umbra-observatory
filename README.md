# UMBRA · 宇宙观测站

[打开观测站](https://cogniflux.me/universe/) · [GitHub Pages](https://amorkriz.github.io/umbra-observatory/) · [数据与授权](DATA.md) · [MIT 代码许可](LICENSE)

![银河系模拟视图](assets/galaxy-cover.jpg)

从银河系出发，滚动鼠标或用双指连续缩放，沿途观察星系群、近邻恒星、太阳系和黑洞。WebGL 2 在浏览器里绘制三维星图。站点使用本地素材和星表，无需账号、服务端程序或外部 API 密钥。缺少 WebGL 2 时启用轻量 Canvas 星图。

## 试试这几条路线

- 从 [可观测宇宙](https://cogniflux.me/universe/#universe) 拉近到 [本星系群](https://cogniflux.me/universe/#local)，点选 [仙女座星系](https://cogniflux.me/universe/#m31)。
- 从 [近邻恒星](https://cogniflux.me/universe/#nearby) 找到 [天狼星](https://cogniflux.me/universe/#sirius)，或者搜索 `HIP 32349`。
- 从 [太阳系](https://cogniflux.me/universe/#solar-system) 进入 [地球](https://cogniflux.me/universe/#earth)、[土星](https://cogniflux.me/universe/#saturn) 或 [太阳](https://cogniflux.me/universe/#sun)。
- 前往 [M87 星系](https://cogniflux.me/universe/#m87-galaxy)，继续放大到它的中心黑洞 [M87*](https://cogniflux.me/universe/#m87)。打开“黑洞结构观测”查看阴影、光子环和吸积盘。

拖动星图改变方向。点标注、星点或搜索结果飞近目标。拖动底部刻度调整视野，点击刻度下方的文字跳到对应尺度。点当前天体名称可看档案、复制该天体的链接。网址记录所选天体，不记录临时镜头角度。

| 快捷键 | 操作 | 快捷键 | 操作 |
| --- | --- | --- | --- |
| `/` | 搜索中文名、英文名或编号 | `?` | 观测指南 |
| `+` / `-` | 放大、拉远 | 方向键 | 旋转 |
| `H` | 银河系 | `R` | 视角复位 |
| 空格 | 暂停或播放 | `O` | 自动环绕 |
| `L` | 开关标注 | `I` | 打开天体档案 |
| `M` | 环境音，默认关闭 | `S` | 保存 PNG |
| `F` | 沉浸全屏 | Backspace | 返回前一目标 |
| `1` / `2` / `3` | 三个黑洞 | Esc | 关闭弹层或退出全屏 |

## 本地运行

使用 Python 3 静态服务器即可，无需构建或安装前端依赖。

```sh
git clone https://github.com/Amorkriz/umbra-observatory.git
cd umbra-observatory
python3 -m http.server 8080 --bind 127.0.0.1
```

打开 [本地观测站](http://127.0.0.1:8080/)。ES 模块和星表需要通过 HTTP(S) 读取。可使用 Node.js 20 或更高版本运行 `node tools/check.mjs`，检查星表、别名、页面引用和不同画幅下的相机路线。

## 部署

将 `index.html`、`blackhole.html`、同级的 `.js` / `.css` 和整个 `assets/` 放到静态目录。支持根目录或子路径。请让服务器按正确的 MIME 类型返回 JavaScript 模块，保留文件名大小写。部署到其他域名时把两份 HTML 中的 `og:image` 换成新地址。GitHub Pages 可直接发布 main 分支的根目录。

## 实现

- `atlas.js` 对接星表，提供中文别名、搜索、尺度单位和天体信息。`navigation.js` 使用对数缩放和相对坐标，在需要跨越大距离时先拉远镜头。
- `engine.js`、`space-gl.js` 和 `fields.js` 绘制星系体积、独立的三维星点、恒星表面、行星、轨道邻域和模拟宇宙网。`interface.js` 负责投影标注、选择和档案。
- `renderer.js`、`shaders.js` 和 `geodesics.js` 用四阶龙格–库塔法预计算史瓦西黑洞附近的光路，再由 GPU 采样盘面和背景。`blackhole.html` 保留单独的结构观测界面。
- `tools/build_catalog.py` 使用固定的上游版本与校验值重新生成星表。已包含生成结果。`tools/plasma.mjs` 可选用 Node.js 和 sharp 再生成气体纹理。

<a id="data"></a>
## 数据边界与许可证

内置 109,399 条 HYG 恒星记录和 10,057 条星系记录。太阳和银河系另列。近邻恒星和星系尽可能使用星表坐标，部分星系距离由红移粗估。星系形态、星系内部未编目的恒星、天体表面和宇宙网为艺术模拟。这里没有实时望远镜影像，也不能用于精密测量。

原创代码使用 [MIT](LICENSE) 许可。星表、字体及其他素材的授权与引用见 [DATA.md](DATA.md)。
