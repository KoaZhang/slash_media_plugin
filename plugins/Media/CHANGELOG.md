# 更新日志

## 0.6.0

- 增加单项操作：Preview、New tab、Copy path、Copy link。
- 增加插件自绘的 Scene/Image 轻量预览弹层。
- 预览弹层补充类型、日期、评分、分辨率、时长、文件大小、studio、performers、tags、galleries、organized、O counter、play count、路径等元数据。
- 预览功能保持独立，不依赖 Stash 原生 Lightbox 或 ScenePlayer。

## 0.5.0

- Grid、List、Wall 都支持混合选择。
- 支持当前页内 Shift 连选。
- 增加选择当前页和清空选择。
- 增加安全批量操作：复制 ID、打开详情页、跳转到原生 Scenes 或 Images 页面。
- 选择状态在内部按 Scene ID 和 Image ID 拆分保存。

## 0.4.0

- 增加 Grid、List、Wall 三种视图模式。
- 增加 URL 状态 `view=grid|list|wall`。
- 工具栏补充搜索、类型、排序、方向、每页数量、视图和重置。
- 增加适合查看路径和元数据的 List 视图。
- 增加适合快速视觉浏览的 Wall 视图。

## 0.3.0

- 增加类型过滤：All、Scenes、Images。
- 增加 URL 状态 `type=all|scene|image`。
- 在选择单一类型时跳过另一类不必要查询。
- All 模式下增加 Scene/Image 拆分计数。

## 0.2.0

- 扩展 GraphQL 字段，获取更丰富的 Scene/Image 元数据。
- 增加 Scene/Image 共用的归一化媒体对象。
- 卡片补充评分、分辨率、时长、文件大小、studio、performers、tags、galleries、organized、O counter、play count 等信息。
- 调整网格和卡片视觉，使信息密度更接近 Stash 原生浏览页。

## 0.1.0

- 增加初始 `/media` 路由。
- 增加 DOM 注入式顶部导航按钮。
- 使用直接 `/graphql` 请求加载 Scenes 和 Images。
- 增加混合 Grid 浏览，支持搜索、排序、分页和原生详情页链接。
- 避免使用 Stash 内部 React 组件和 generated GraphQL hooks，以规避上下文相关的渲染错误。
