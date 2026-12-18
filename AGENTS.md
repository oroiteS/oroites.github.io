# oroite 个人主页维护指南

本指南适用于整个仓库。用中文与用户沟通，网站公开文案和图片说明用英文。保留现有主题和未涉及的功能。当前导航为 About、Blog、Gallery，无底栏。Projects、Skills、Publications 和 Preprints 都是首页栏目。

## 按需求定位文件

先看下表第二列。只改文案、条目或图片时，通常改这一列就够了。需要调整结构、样式或排查显示问题时，再看第三列。Eleventy 构建生成的 `_site/` 会被覆盖，始终修改源文件。

| 需求 | 先查看和修改 | 涉及布局或交互时再看 |
| --- | --- | --- |
| 新增或编辑博客 | [文章登记表](metadata/blog.yml)、[正文目录](content/blog/)、[配图目录](assets/blog/) | [列表模板](_layout/_content/blog.html)、[列表样式](_style/blog.liquid) |
| 修改博客详情页 | [详情模板](_layout/_content/_sub-pages/blog-post.html)、[详情样式](_style/_sub-pages/blog-post.liquid) | [详情页生成入口](blog-post.njk)、[Markdown 渲染](eleventy.config.ts) |
| 修改首页介绍、教育、项目等 | [个人介绍](content/about.md)、[首页数据](metadata/about.yml)、[站点配置](site.yml) | [首页模板](_layout/_content/about.html)、[首页样式](_style/about.liquid) |
| 增删或排列图库照片 | 原片放在 `assets/gallery/private/`，新增或替换后运行 `pnpm gallery`。查看[导入脚本](src/gallery.swift)和[图库配置](metadata/gallery.yml) | [图库模板](_layout/_content/gallery.html)、[图库样式](_style/gallery.liquid)、[分栏、随机排序和放大逻辑](src/gallery-client.ts)、[生成预览图](src/gallery-previews.ts) |
| 改导航、页面标题或副标题 | [站点配置](site.yml) 的 `pages` | [导航模板](_layout/_components/navbar.html)、[页面入口](_index.html)、[网页头部](_layout/_components/head.njk) |
| 改默认主题、页面宽度或加载动画 | [站点配置](site.yml) 的 `default_theme`、`width`、`loader` | [配色](_style/_components/palette.liquid)、[全局样式](_style/_components/global.liquid)、[共享布局](_layout/base.njk) |
| 改深浅主题背景、文字和链接颜色 | [配色](_style/_components/palette.liquid) 中的 `:root`（深色）和 `[data-theme="light"]`（浅色） | 主背景用 `--bg-primary`，卡片和引用块用 `--bg-secondary`。切换两种主题检查正文、链接和辅助文字的对比度 |

## 新增或编辑博客

1. 在 `content/blog/` 新建正文，例如 `content/blog/understanding-agent-memory.md`。直接写 Markdown，无需 front matter。模板会输出标题，正文从段落或二级标题开始。文件名建议用小写英文和连字符，且全站唯一。
2. 在 `metadata/blog.yml` 的 `posts` 中登记文章。首次添加时用下例替换 `posts: []`，保留原有的 `adjustment` 和 `banner`。后续只插入列表项，展示顺序与 YAML 一致。
3. 如需封面或插图，把文件放进 `assets/blog/`。封面用 `image`，正文用 `![Memory retrieval diagram](/assets/blog/diagram.png)`。正文图片的说明文字也会显示为图注。

```yaml
posts:
  - title: "Understanding Agent Memory"
    date: "2026-12-17"
    path: content/blog/understanding-agent-memory.md
    tags: [LLM, Memory]
    image: assets/blog/agent-memory.png
```

- `tags` 和 `image` 可省略。没有对应封面文件时删掉示例中的 `image` 行。站外文章用 `link` 替换 `path`，无需创建正文。
- 本地 `path` 从仓库根目录写起，不加前导斜杠。构建时只读取已登记的正文，文件名决定详情页地址，例如 `/blog/understanding-agent-memory/`。改标题不会改变地址。
- 首页的 Latest Blog Posts 需要单独维护。若要推荐这篇文章，在 `metadata/about.yml` 的 `blog.items` 中添加相同的 `title`、`date`、`path` 或 `link`，可加 `description`。改名、移动或删除文章时，同步检查两份 YAML 和站内链接。
- 调整列表横幅用 `banner.image` 和 `banner.alt`，尺寸用 `adjustment.banner` 和 `adjustment.post`。正文公式、任务列表和图片渲染由 `eleventy.config.ts` 处理。

验证时从 `/blog/` 点击文章，检查标题、正文、配图和标签。若添加了首页推荐，也从首页点一次。

## 修改首页

先根据内容找到对应字段。只有改变栏目顺序、增加新栏目或改变呈现方式时，才需要改 `_layout/_content/about.html`，再按需调整 `_style/about.liquid`。

| 内容 | 文件与字段 |
| --- | --- |
| About Me 正文、研究方向、导师链接 | `content/about.md`，由首页模板直接读取 |
| 问候语、姓名、导航昵称 | `site.yml` 的 `greeting`、`first_name`、`middle_name`、`last_name`、`nickname` |
| 标语和头像 | `metadata/about.yml` 的 `tagline`、`profile.picture`。当前头像和 `site.yml` 的 `icon` 共用 [avatar.jpg](assets/avatar.jpg)，只换头像时使用新文件名 |
| 头像下的联系方式 | `metadata/about.yml` 的 `profile.github` 填不带 `@` 的用户名，`profile.email` 填公开邮箱。邮件链接和复制按钮共用这个地址。修改复制反馈时看 [src/contact.ts](src/contact.ts)，测试剪贴板可用和被拒绝时的表现 |
| Education | `metadata/about.yml` → `education.items`，每项填 `school`、`degree`、`date` |
| Projects、Skills | `metadata/about.yml` → `projects.items` 或 `skills.items`，每项填 `title`、`url`、`description` |
| Publications、Preprints | `metadata/about.yml` → `publications.items` 或 `preprints.items`，每项填 `title`、`date`、`authors`、`journal`，按需加 `tags` 和 `links` |
| News、Latest Blog Posts | `metadata/about.yml` → `news.items` 或 `blog.items`。动态填 `date` 和 `description`，博客推荐见上节。各自的 `feature-title` 控制栏目标题 |

各栏目按 `items` 的顺序展示。Education 固定显示，其余列表在 `items: []` 时自动隐藏。首次添加论文时，把对应的空数组改为列表即可。论文的 `tags` 是对象，可写 `subject`，配色需同时提供 `bg_color` 和 `text_color`。`links` 是列表，每项提供 `name` 及 `url` 或 `src`，可加 `icon`。

验证时打开 `/`，检查栏目顺序、空栏目、头像和改动过的链接。新增项目默认只更新首页 Projects 列表。

## 修改 Gallery

### 导入手机照片

1. 将原片放在 `assets/gallery/private/` 的第一层。没有这个目录时先创建。图库中只有 `private/` 被 Git 忽略，原片、配对视频和导入记录都放在这里，不要强制加入 Git。
2. **每次新增或替换照片后，在 macOS 项目根目录运行 `pnpm gallery`。** 只改排列顺序或图片说明时，直接编辑 `metadata/gallery.yml` 即可。本地导入需要 Swift、系统 ImageIO 和 `jpegtran`（libjpeg-turbo）。GitHub Pages 只构建导出的 JPG，无需运行导入脚本。
3. 检查 `assets/gallery/public/` 里的网页副本，再用 `pnpm dev` 预览 `/gallery/`。检查人脸、车牌、门牌、屏幕内容及照片中可见的文字。脚本仅清除文件元数据和附带的视频，不会对画面打码。
4. 只将确认要公开的 `photo-*.jpg` 副本加入 Git。文件名来自导出内容的摘要，原文件名与副本的对应关系见本地 `assets/gallery/private/.imports.json` 的 `filename` 字段。发布前检查 `git diff --cached --name-only`。不要把原片放到 `public/` 或其他静态资源目录。

脚本读取 JPG、JPEG、HEIC、HEIF、PNG、WebP 和 AVIF 的主画面，校正方向后转成 sRGB JPG，最长边 2560 像素，小图不放大。安卓动态照片只保留静态画面，Apple Live Photo 需要提供 HEIC 或 JPG 静态原片。同目录的 MOV、MP4 和 M4V 会跳过。单独的视频不提取帧。

脚本检查原片和副本的文件标识、大小及时间戳。两者都没变化时跳过，不读取图片内容，也不重写导入记录。缺少副本时会重新生成。如需原像素尺寸，运行 `pnpm gallery --full-size`，结果和独立缓存分别放在 `assets/gallery/private/full-size/` 和 `assets/gallery/private/.imports-full-size.json`。两种模式都保留原片。

替换或删除原片不会自动删除旧的公开 JPG。先查导入记录，确认没有其他原片共用该副本。要撤下照片时，将原片移出 `private/` 的第一层，再从 `public/` 移除对应的 JPG，并同步更新显式列表。否则下次导入可能重新生成副本。

### 按目录自动收录和随机展示

```yaml
shuffle: true
images:
  - path: assets/gallery/public/
```

默认扫描已导出的网页副本，无需逐张登记。保留目录末尾的 `/`。构建时会核对公开文件名与内容摘要，手动改名或覆盖文件会影响收录。

每次打开或刷新图库时，浏览器会打乱一次顺序。窗口尺寸改变时只重新分栏。随机排序不改变图片 URL，浏览器可以复用缓存。要按列表顺序展示，将 `metadata/gallery.yml` 中的 `shuffle` 改为 `false`。

`pnpm dev` 和 `pnpm build` 会用 Sharp 从已验证的公开 JPG 生成 WebP 预览图，缓存在 `node_modules/.cache/gallery/`，无需手动生成或提交。调整尺寸或压缩质量时改 [预览图生成脚本](src/gallery-previews.ts)。图库只在接近可视区域时加载预览图，点击放大时再加载对应的公开 JPG。外部图片沿用原链接。打开浏览器网络面板，检查初次访问没有请求 `assets/gallery/public/` 中的大图，刷新后顺序变化，滚动时继续加载预览图。

### 指定顺序或逐张填写说明

把目录条目替换为完整的图片列表，保留所有仍需展示的图片。本地文件用 `path`，外部图片用 `src`。同一张图片同时被目录扫描和单独登记时会出现两次。

```yaml
shuffle: false
images:
  - path: assets/gallery/public/photo-0123456789abcdef01234567.jpg
    alt: "Sunset over the river"
  - src: https://example.com/photo.jpg
    alt: "A mountain landscape"
```

将示例文件名换成实际生成的文件名。仅从列表去掉条目不会撤下已提交的图片文件。删除图片前检查显式列表和其他页面引用。打开 `/gallery/` 检查顺序和加载情况。改分栏时验证 480px 及以下一列、481–768px 两列、更宽时三列。改图片放大功能时，同时检查图库和博客正文图片，确认关闭按钮、点击背景和 Escape 都能关闭。放大层的结构和样式分别在 `_layout/base.njk` 和 `_style/_components/global.liquid`。

## 其他常见改动

- **新增页面**时，在 `site.yml` 的 `pages` 加入 `title`、`url`、`page`、`css`，参考 Gallery 创建对应的模板和样式。`page` 相对 `_layout/`，`css` 指向生成的 CSS。`_index.html` 只为有字符串类型 `page` 的条目生成页面。导航按 `pages` 排列，左侧昵称链接到第一项，保持首页在首位。
- **新增页面数据**时，在 `metadata/` 下添加 YAML 文件，模板按文件名读取数据，例如 `metadata/gallery.yml` 对应 `gallery.images`。读取 Markdown 正文需在模板中调用 `renderFile`，可参考首页。
- **改交互**时，先看 [全局脚本](_scripts/global.js) 和 [组件目录](_scripts/_components/)。主题、移动菜单、阅读进度和返回顶部依次对应 `theme.js`、`hamburger.js`、`progress_bar.js`、`scroll_top.js`。脚本由共享布局引入。
- **改 404 页面**时，查看 [入口](_404.html)、[内容](_layout/_content/404.html) 和 [样式](_style/404.liquid)。
- **改构建或依赖**时，查看 [构建配置](eleventy.config.ts)、[包管理配置](package.json) 和 [锁文件](pnpm-lock.yaml)。静态资源复制和部署路径在构建配置中处理，依赖变更用 pnpm 更新锁文件。

## 本地验证

使用 Node.js 24 或更高版本和 pnpm。在仓库根目录按需执行以下命令。

```sh
pnpm install --frozen-lockfile  # 首次安装或依赖变化时
pnpm dev                       # 按终端输出的地址预览
pnpm build                     # 生成静态站点
git diff --check               # 检查改动中的空白问题
```

修改共享布局或样式后，检查首页、博客和图库的桌面端、移动端及深浅主题。删除或改名后，旧文件可能仍留在 `_site/`，可用新的临时输出目录验证。

## GitHub Pages 部署

仓库为 `oroiteS/oroites.github.io`，主页发布在 `https://oroites.github.io/`。推送到 `main` 会触发 [部署工作流](.github/workflows/deploy.yml)，由 GitHub Actions 安装依赖、构建并发布 `_site/`。无需提交生成目录。发布后在 Actions 检查 `build` 和 `deploy` 两个任务，再访问线上首页、博客和图库。

若推送后没有触发部署，用 `gh run list --workflow deploy.yml --event push --commit "$(git rev-parse HEAD)"` 核对当前提交，再检查工作流是否启用以及 Settings → Pages 的发布来源是否为 GitHub Actions。

如果需要重新发布远端 `main` 的现有版本，在 Actions → Deploy homepage to GitHub Pages → Run workflow 中选择 `main`，或在仓库根目录运行 `gh workflow run deploy.yml --ref main`。用 `gh run list --workflow deploy.yml --limit 3` 查找对应的运行记录，再用 `gh run watch <运行编号> --exit-status` 跟踪结果。手动发布不会包含尚未推送的本地改动。

根域名部署时保持 `site.yml` 中的 `baseurl` 为空。工作流通过 `PAGES_BASE_PATH` 传入 GitHub Pages 的实际路径。模板中本地资源用 `assetUrl` 过滤器，站内页面链接按现有模板拼接 `site.baseurl`，避免写死部署前缀。
