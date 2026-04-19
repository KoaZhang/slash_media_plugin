# Media 路线图

这个文档用于记录 Media 插件的计划、完成状态和后续候选方向。

Media 是一个 Stash UI 插件，目标是在 `/media` 中混合浏览 Scenes 和 Images。当前实现坚持插件自绘 UI：不直接复用需要 Stash 应用内部上下文的 React 组件，而是通过直接请求 `/graphql` 获取数据。

## 已完成阶段

### Phase 1：卡片与网格视觉对齐 - 已完成

完成于 `0.2.x`。

- 扩展 GraphQL 查询字段，补充 Scene 和 Image 的元数据。
- 增加统一的媒体归一化模型，让 Scene/Image 能进入同一套渲染流程。
- 卡片补充评分、分辨率、时长、文件大小、studio、performers、tags、galleries、organized、O counter、play count 等信息。
- 调整网格间距、卡片宽度、缩略图处理、标题截断和元信息密度。
- 保留明确的 `Scene` / `Image` 类型徽标，避免混排后难以识别。

### Phase 2：URL 状态与类型过滤 - 已完成

完成于 `0.3.x`。

- 增加 `type=all|scene|image`。
- 在工具栏增加类型选择器。
- 在只看 Scene 或只看 Image 时跳过不必要的另一类查询。
- All 模式下显示 Scene/Image 拆分计数。
- 保持混合分页策略：两边各取足够数据，合并、排序后再截取当前页。

### Phase 3：工具栏与视图模式 - 已完成

完成于 `0.4.x`。

- 增加 `view=grid|list|wall`。
- 增加 Grid、List、Wall 三种视图。
- 工具栏补齐搜索、类型、排序、方向、每页数量、视图和重置。
- Wall 视图只做浏览，不接入原生 Lightbox。

### Phase 4：选择与安全批量操作 - 已完成

完成于 `0.5.x`。

- Grid、List、Wall 都支持选择。
- 支持当前页内 Shift 连选。
- 支持选择当前页和清空选择。
- 选择状态按对象类型拆分：
  - `selectedScenes`
  - `selectedImages`
- 增加低风险批量操作：
  - 复制选中 ID。
  - 批量打开详情页。
  - 跳转到原生 Scenes 或 Images 页面。
- 未加入删除、编辑、导出、生成等写操作。

### Phase 5：详情入口与轻量预览 - 已完成

完成于 `0.6.0`。

- 增加单项操作：
  - Preview
  - New tab
  - Copy path
  - Copy link
- 增加插件自绘的 Scene/Image 预览弹层。
- 预览弹层显示基础元数据：标题、类型、日期、评分、分辨率、时长、文件大小、studio、performers、tags、galleries、organized、O counter、play count、路径。
- 卡片点击仍然进入原生详情页：
  - Scene -> `/scenes/:id`
  - Image -> `/images/:id`
- 未实现原生 Lightbox 或 ScenePlayer。

## 稳定架构

除非后续做过单独兼容验证，否则保持这些决策：

- 使用 `PluginApi.register.route("/media", ...)` 注册页面。
- 使用 DOM 观察和注入方式添加顶部导航按钮。
- 使用直接 `fetch` 请求 `/graphql`。
- 使用插件自绘的 cards、list、wall、selection 和 preview UI。
- 混合浏览页默认不放入破坏性或写操作；如果未来加入，必须按 Scene/Image 类型拆分。

不要在没有专项测试的情况下重新引入：

- `MainNavBar.MenuItems` React patch。
- 原生 `SceneCard` 或 `ImageCard`。
- generated `PluginApi.GQL` hooks。
- `react-intl` 组件或 hook。
- Stash Lightbox 或 ScenePlayer 内部组件。

## 后续候选方向

### 高级过滤

可能作为下一阶段。

- 增加更多 URL 状态：
  - `rating`
  - `date`
  - `organized`
  - `studio`
  - `performer`
  - `tag`
  - `gallery`
- 优先实现 Scene 和 Image 两边都能清晰映射的公共过滤。
- 如果后续增加 Scene-only 或 Image-only 条件，UI 需要明确标记。
- 不对两边语义不一致的过滤条件做模糊兼容。

### 更安全的原生页面跳转

- 优化从混合选择跳到原生 Scenes/Images 页面的体验。
- 只有在 Stash 支持稳定过滤 URL 编码时，才考虑生成类型专属搜索 URL。

### 可选写操作

写操作目前不属于当前版本范围。

如果未来加入：

- Scene 更新只能调用 Scene mutation。
- Image 更新只能调用 Image mutation。
- 删除操作必须有确认弹层，并明确显示 Scene/Image 数量。
- 混合写操作必须在内部按对象类型拆分执行。

### 视觉微调

- 根据原生 Stash 页面截图继续调卡片尺寸和元信息密度。
- 改善 Wall 视图 hover 操作的可发现性。
- 只有在 Stash 版本间预览资源足够稳定时，才考虑 Scene hover preview。

## 测试清单

有实质改动后运行：

```bash
node --check plugins/Media/media.js
```

确认运行文件没有重新引入禁用依赖：

```bash
grep -nE "MainNavBar\.MenuItems|SceneCard|ImageCard|react-intl|PluginApi\.GQL|useFindScenesQuery|useFindImagesQuery|loadableComponents" plugins/Media/media.js plugins/Media/media.css plugins/Media/Media.yml
```

手动检查：

- Reload Plugins 后确认控制台出现 `[Media] plugin loaded v...`。
- `/media` 能直接打开，刷新后不 404。
- 顶部导航按钮存在，并能进入 Media。
- Scene/Image 能正常混排。
- 点击 Scene/Image 能进入原生详情页。
- 搜索、排序、方向、类型、视图、页码、每页数量能通过 URL 状态在刷新后保留。
- 空结果、只有 Scene、只有 Image、GraphQL 报错时不白屏。
- Grid、List、Wall 在桌面和移动端都能使用。
- 三种视图下选择功能正常。
- Preview 能打开和关闭。
- 原生 `/scenes` 和 `/images` 页面不受影响。
