# 藏书室

[浏览馆藏](https://instanton31.github.io/cangshushi/) · [云端服务维护](guides/cloud.md) · [验收记录](guides/acceptance.md)

静态检索站使用 GitHub Pages，文件由 Cloudflare Worker 通过 R2 绑定提供。公开目录含 635 条书目，关联 594 份独立文件。PDF 与 TXT 可在线阅读，所有列出的格式均支持下载。按 / 聚焦检索框，使用空格组合关键词，Esc 关闭详情。

## 本地预览

在仓库根目录使用 Python 3.11 以上版本运行 `python tools/preview.py`，访问 http://127.0.0.1:8765/cangshushi/ 。本地可检查检索、详情和布局。跨域阅读允许的来源为已发布的 GitHub Pages 域名，请在线上验证云端阅读。

## 发布检查

```powershell
python -m unittest discover -s tests
node tests/search.cjs
node tests/worker.mjs
python tools/check.py docs
```

Node.js 使用 22 以上版本。暂存所有改动后再运行 `python tools/check.py`，核对文件清单、内容和索引。浏览器回归使用 Python Playwright，执行 `python tests/browser.py`。真实文件须在确认允许公开后才可列入目录。请将原件、个人配置、私有审核清单和授权记录留在仓库之外。

tools/catalog.py 仅用于旧版站内小文件审核流程，不能用它覆盖当前云端目录。线上数据和 Worker 必须同步更新。
