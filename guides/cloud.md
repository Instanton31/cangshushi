# 云端服务

网站从 docs/data/catalog.json 读取公开书目。Worker 在部署时打包同一份目录作为允许访问的清单，绑定专用桶 BOOKS。没有登录或访客身份限制。知道编号的人可以下载文件并保留副本。

- GET /download/{id} 提供附件，文件名含题名与编号。HTML 等文件按二进制附件发送，不在站内执行。
- GET /read/{id} 仅允许 PDF 和 TXT。支持 HEAD、OPTIONS 和单段 Range。PDF 阅读器使用 PDF.js，许可见 docs/assets/pdfjs/LICENSE。进度按文件摘要记录在本机浏览器。
- 编号以 b1 开头，后接五位数字。更名和排序不改变现有编号，不复用撤下编号。多个书目可以共用一份文件。密钥只在本机授权环境中使用。
- 未列入目录的对象无法通过这个 Worker 读取。不要开放整个桶的公共访问。

## 访问线路

主线路为 https://books.instanton31.online ，由同一 Worker 的自定义域名提供。保留 workers.dev 作为备用入口。阅读器首次连接失败时自动尝试备用线路，详情页也提供备用下载。两条线路共用 R2 绑定和书目清单。

## 更新和撤下

先在仓库外核对书目、封面、分发授权和文件摘要。将通过审核的对象上传至专用桶，检查文件大小和摘要。更新公开 JSON、封面和对应验收基线。核对公开内容不含历史文件名、个人路径和未批准字段。

通过本地检查后，在授权环境执行 `wrangler deploy --config worker/wrangler.toml`。用 `node tests/worker.mjs --live` 检查公网接口，再推送到 GitHub Pages 的 main 分支 /docs 发布源。Pages 推送不会自动更新 Worker。使用 `python tests/reader.py --live` 复核在线阅读。

撤下时从允许清单及网站中移除书目和封面，重新部署服务，检查旧地址返回 404。清理存储时核对其他条目是否仍指向同一对象。公开过的历史版本和已有副本可能继续存在。
