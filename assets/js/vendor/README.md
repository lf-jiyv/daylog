# xlsx.full.min.js

- 来源：`xlsx` 0.18.5（SheetJS Community Edition）
- 下载地址：`https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js`
- 许可证：Apache-2.0
- 用途：在本地解析用户选择的 `.xlsx` 工作日志，不联网、不上传文件。

说明：

- 这是项目里唯一的三方运行时依赖，内置在本地，避免离线电脑访问 CDN。
- 如果使用环境的安全规范不允许引入该库，可以删除本文件并移除 `index.html` 中的引用；CSV 导入仍可使用。
- 升级时替换本文件并记录版本号，不要改动其他业务代码。
