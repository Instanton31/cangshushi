# 藏书室云端试读

主页使用 GitHub Pages，阅读器位于 reader.html#b000001。样站仅有两份四页 PDF 和一份 UTF-8 TXT 接入云端。其余条目仅展示书目信息。点击书籍详情中的「在线阅读」即可试读。左右方向键、左右滑动或页码框可以翻页，正文查找按匹配页跳转。阅读器将当前 PDF 页码按文件摘要记在本机浏览器内。扫描图片没有文字层时无法全文检索。

## 文件来源

- 专用私有桶 cangshushi-books，通过 BOOKS 绑定到 cangshushi-api。没有打开桶的 r2.dev 公共访问。公开接口为 https://cangshushi-api.cangshushi.workers.dev/read/b000001 及同域的 /download/b000001。
- Worker 仅接受 worker/index.mjs 中 samples 清单的三个编号。原始对象路径不由访客指定，接口没有列目录、上传、修改或删除操作。允许任何访客读取这三份公开文件。跨域读取响应头允许 https://instanton31.github.io，此项不限制直接打开网址。
- 阅读使用 inline，下载使用 attachment。支持单段 Range、HEAD 和 OPTIONS。访问错误编号会返回 404。仅在 Worker 中加入公开清单后，单独上传到桶里的对象才可从该接口获取。
- 本地预览使用站内样本。GitHub Pages 上的已核对版本优先使用 R2。打开云端文件失败时，自动尝试同一份站内样本。阅读器底部显示实际来源。下载入口下另有备用下载。公开样本也可从 GitHub 仓库获取。
- 浏览器内使用 PDF.js 5.7.284，按 Apache 2.0 许可分发，见 docs/assets/pdfjs/LICENSE。仅接入当前样本需要的功能。EPUB 阅读、扫描件 OCR、跨设备同步、原书库导入及大文件上传未接入。

## 复测与维护

从仓库根目录执行以下命令，需 Node.js 22 以上版本、Python 3.11 以上版本及相应的浏览器测试环境。

```powershell
node tests/worker.mjs
node tests/worker.mjs https://cangshushi-api.cangshushi.workers.dev
python tests/reader.py
python tests/reader.py --live
```

前两项分别测试本地模拟桶和公网端点。浏览器测试会在仓库上层的 cangshushi-preview 文件夹保存截图。线上测试要求浏览器能访问 workers.dev 和 GitHub Pages，检查正常的 R2 阅读及断开云端后的备用阅读。

Worker 与 Pages 分开部署。修改 Worker 后需使用已登录的 Wrangler 运行 `wrangler deploy --config worker/wrangler.toml`。GitHub 推送只更新 Pages 和自动校验，不向 R2 上传文件，不更新 Worker。

样本更新时按内容摘要生成新文件名，使用 Wrangler 将核准文件单独上传至 demo/v1/，同步更新 worker/index.mjs 中的文件名与字节数、docs/assets/search.js 中的云端版本清单和 docs/data/catalog.json。检查前端备用文件与远程摘要一致后再发布。不得将 Cloudflare 密钥、真实路径或未核准文件放入项目。当前清单仅用于虚构书目，接入真实书库前应另行设计不依赖 GitHub 保存原文件的发布流程。

撤下时先从 Worker 清单移除并重新部署，复测远端 404。再移除站内副本、公开下载记录和详情入口并更新 Pages。重新生成站点不会主动删除 R2 对象。旧版公开历史和访客已下载的副本不能保证收回。
