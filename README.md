# 藏书室

[云端阅读及 R2 维护说明](guides/cloud.md) · [试读《星轨与时间》](https://instanton31.github.io/cangshushi/reader.html#b000001)

静态中文馆藏检索站。docs 可单独托管，演示数据为虚构内容。无需登录或数据库。所有 URL 以站点目录为基准。

## 在 Windows 本地预览

在本目录打开 PowerShell，使用 Python 3.11 以上版本。

```powershell
python tools/preview.py
```

打开 http://127.0.0.1:8765/cangshushi/ 。按 Ctrl+C 结束。直接双击 HTML 时浏览器可能限制 JSON 请求。按 / 聚焦搜索，空格分隔的词必须同时匹配。打开书目后可复制详情链接，按 Esc 关闭。

## 维护示例

前端位于 docs/assets。修改后在仓库根目录执行以下检查。

```powershell
python -m unittest discover -s tests
node tests/search.cjs
python tools/check.py docs
```

浏览器验收使用独立的 Python Playwright 环境。安装 playwright 及其 chromium、firefox、webkit 内核后执行 `python tests/browser.py`，仅用于 30 条样例。运行会在仓库上层写入 view1440.png、view360.png。使用 Windows 字体和 Pillow 执行 `python tools/demo.py ../new-demo` 可在空目录重新生成最初的虚构书目及单页封面样本。当前四页试读版另行制作，请勿用旧版生成结果覆盖。PDF 的生成时间会影响摘要。

## 制作候选版本

只在准备审核真实资料时操作。把配置、审核表、差异报告和候选版放在书库与仓库之外的独立私有目录。请先备份审核表。示例配置 config.json 如下。

```json
{"root":"D:/示例书库"}
```

源目录下应有 馆藏网页资源/catalog.js，格式为 window.catalog = JSON 数组。文件路径相对于书库，图片路径相对于馆藏网页资源。扫描只读，计算每份文件摘要可能需要几分钟。

```powershell
python tools/catalog.py scan ../private/config.json
```

编辑同目录的 review.json，参考 [审核表示例](guides/review.example.json)。只修改以下决策字段，保留其余字段。

- public 为书目公开开关。逐项核对 meta 中全部文本没有隐私后，将 checked 设为 true。新条目默认关闭。未公开时将 cover 设为 false，link 设为 none，approved 和 sourceUrl 留空。
- cover 单独授权图片，缺图使用题名卡。转换 WebP 时需要本地 Pillow。原图不修改。
- identifier 可填已核对的公开标识。sourceUrl 只接受 https://arxiv.org/abs/ 加数字论文编号，可带版本号。原路径、旧名、备注和链接不会进入公开数据。
- link 默认为 none。只有确认有权永久分发且检查完批注、个人信息、水印和嵌入内容后才设为 local，并将当前 sha 完整复制至 approved。支持 PDF、UTF-8 TXT、EPUB。程序仅检查格式特征、路径、大小和摘要，无法代替人工内容审核。
- 记录 absent 为 true 表示源目录已撤下，保留编号并关闭所有公开开关。改名可按唯一摘要沿用编号。匹配有歧义时人工核对旧条目与新路径后重新扫描。

```powershell
python tools/catalog.py build ../private/config.json v001
python tools/check.py ../private/v001
python tools/preview.py ../private/v001
```

每次使用新版本名。查看 v001.report.json，与当前 docs 比较新增、变更、撤下、文件清单、摘要、封面和下载数量。单文件超过 25 MiB 或站点超过 300 MiB 会暂停生成。按报错字节数复核存储选择。文件变化后重新扫描，重新批准下载。生成失败时不会覆盖现有 docs。

## 发布和撤下

发布前另行确认账号、独立公开仓库名和授权。首轮使用纯样例。正式版仅把已验收的候选目录整体替换到 docs，避免旧文件残留。确认 Git 中没有本地配置、报告、源目录、凭据或未核准文件。暂存后执行 `python tools/check.py`、`git diff --cached --stat` 和人工内容检查。该脚本检查索引文件名及内容与工作区的一致性，不能证明文字内容已经获准。

推送后在 GitHub 仓库 Settings → Pages 选择 Deploy from a branch → main → /docs。用未登录窗口检查首页、详情地址、下载和摘要。记录版本与清单，逐项复测手机、不同网络及 QQ。公开 JSON 和下载都可以被复制。

撤下资料时重新生成候选目录并检查差异，禁止直接回滚到含已撤下资料的版本。误发布时先暂停公开访问，检查分支、历史、发布包和缓存。已流出的副本无法保证收回。

详见[本地验收记录](guides/acceptance.md)。
