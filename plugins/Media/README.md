# Media

Media 是一个 Stash UI 插件，用来增加 `/media` 页面，并在顶部导航栏的 Images 后面追加 Media 按钮。

这个页面会把 Stash 原生 Scenes 和 Images 页面中的同源内容混合展示。条目本身仍然是 Stash 原生对象：Scene 会打开 `/scenes/:id`，Image 会打开 `/images/:id`。

## 兼容性

- 目标 Stash 版本：`v0.31.1`
- 当前插件版本：`0.6.0`
- 运行方式：由 Stash 插件系统加载的普通浏览器 JavaScript
- 不需要构建步骤

## 功能

- 在 `/media` 混合浏览 Scene 和 Image。
- 类型过滤：All、Scenes、Images。
- 三种视图模式：Grid、List、Wall。
- 搜索：使用 Stash 列表查询中的顶层 `q` 条件。
- 排序：支持 date、title、rating、created time、updated time、path。
- URL 状态保存：`q`、`page`、`perPage`、`sort`、`direction`、`type`、`view`。
- 基于 Scene 和 Image 合计数量的分页。
- 混合选择：选择当前页、清空选择、复制 ID、批量打开详情页。
- 单项操作：Preview、New tab、Copy path、Copy link。
- 自绘轻量预览弹层，支持 Scene 和 Image。

## 安装

把整个 `Media` 目录复制到 Stash 的 `plugins` 目录：

```text
plugins/Media/
  Media.yml
  media.js
  media.css
  README.md
  ROADMAP.md
  CHANGELOG.md
```

然后在 Stash 的 Settings > Plugins 中 Reload Plugins，再强制刷新浏览器页面。控制台应该能看到：

```text
[Media] plugin loaded v0.6.0
```

如果控制台显示的是旧版本，说明 Stash 或浏览器还在使用旧的插件脚本缓存。

## 使用

打开 `/media`，或者点击顶部导航栏里的 Media。

工具栏可以控制搜索、类型过滤、排序、排序方向、每页数量和视图模式。这些状态都会写入 URL，所以刷新页面或分享 URL 时可以保留当前浏览状态。

Grid 是默认视图。List 适合查看路径和元数据。Wall 是更密集的缩略图浏览视图。

选中条目后会出现安全的混合选择工具栏。选择状态在内部按对象类型拆分保存，所以 Scene ID 和 Image ID 不会混在同一个写操作里。当前版本只提供低风险的选择操作。

## 范围

Media 当前是“浏览优先”的插件。它包含安全的混合选择辅助功能，但不实现混合批量编辑、删除、导出、生成、Tagger、原生 Lightbox 或 ScenePlayer。

这些操作在 Stash 原生 UI 中本来就是按对象类型拆分的。未来如果要加入写操作，也应该按 Scene/Image 类型分别调用对应 mutation，并且对删除等危险操作做明确确认。

## 架构

这个插件避免使用需要 Stash 应用内部上下文的 React 组件，尤其不会使用：

- `MainNavBar.MenuItems` React patch
- 原生 `SceneCard` 或 `ImageCard`
- `react-intl` 组件或 hook
- generated `PluginApi.GQL` hooks
- Stash Lightbox 或 ScenePlayer 内部组件

当前使用的是：

- `PluginApi.register.route("/media", ...)`
- DOM 注入导航按钮
- 直接 `fetch` `/graphql`
- 插件自绘的 card、list、wall、selection 和 preview UI

## 排障

如果 `/media` 空白，先打开浏览器控制台。插件加载时应该会输出当前版本号。

如果替换文件后 Stash 仍显示旧版本，请 Reload Plugins，然后强制刷新浏览器。

如果复制操作失败，检查浏览器是否允许当前页面写入剪贴板。插件有 fallback 复制逻辑，但某些浏览器策略仍然可能阻止复制。

如果 `Open details` 没有打开多个详情页，通常是浏览器拦截了批量弹窗。可以改用单项的 `New tab` 按钮逐个打开。
