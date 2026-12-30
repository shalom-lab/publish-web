# publish-web

发表论文管理的 **GitHub Pages 前端**（公开仓）。页面本身不含论文 JSON，也不含 PDF。

数据在 [`shalom-lab/publish`](https://github.com/shalom-lab/publish)（建议保持私有）：`data/publications.json` 与 `public/paper/`。本站用 **BYOK** 从浏览器直连 GitHub API 读取；未配置则不展示任何论文。

密钥只放在浏览器 `localStorage`，不会写入代码、不会提交。

## 浏览与复制

- 点击论文行打开详情，桌面端与表格并排，手机端从右侧展开。按 Enter 或空格也可打开，按 Esc 关闭。上、下一篇按当前筛选及排序结果切换。
- 点击标题或任一字段复制该项的值。桌面端也可以将鼠标移到单元格上，再点复制图标。
- 「复制全部」按分组复制这一篇的所有非空字段，含字段名、作者贡献、链接、PDF 路径、ID 和 RIS。隐藏表格列不影响详情。只需简短的参考文献时，使用「复制引文」。
- 搜索支持题目、作者、刊物、年份、DOI 等，空格分隔的关键词需要同时命中。点击统计数字可切换分类。
- 勾选论文后出现批量工具。表头复选框可以全选当前结果，「复制所选详情」按当前顺序复制多篇。筛选后不再显示的论文会取消勾选。
- 顶栏「分享网站」仅提供公开网站地址，不附带连接设置或论文内容。

编辑后需点击「保存到 GitHub」才会同步。若远端文件已更改，页面会保留本地修改并停止保存。请先另存需要保留的修改，再重新加载并核对。

### 详情与模板

- 点击作者姓名可单独复制，作者行末的图标复制整份名单。各分组右上角可复制整组，铅笔图标编辑字段或打开完整表单。桌面端拖动详情左边缘调宽。
- 本人姓名按「本人排名」在作者列表中定位，支持中英文逗号和分号。排名无效或名单人数与已填总数不符时不高亮。共同第一作者计入第一作者，通讯作者可同时拥有其他身份。
- 在详情或批量工具中点「模板复制」。可使用简历、项目申报、成果清单、中英文期刊引文，或从当前模板自定义。期刊引文用现有字段排版，投稿前请按期刊要求核对。
- 「插入字段」可在光标处添加变量。如 `{年份}｜{题目}｜{刊物}｜{本人身份}`。自定义模板保留手写标点和换行，点击「保存模板」后可重复使用。模板保存在当前浏览器的 `publish-templates`，最近使用的模板名保存在 `publish-last-template`。请勿在模板里写入令牌。
- 模板复制同时提供纯文本和富文本。支持富文本的目标应用可保留本人姓名加粗、身份上标。浏览器不支持时自动改用纯文本。

### 筛选、核对与统计

- 点击「筛选」设置年份、影响因子、分区、作者身份或期刊。各条件与搜索词、当前分类同时生效。手填年份与影响因子范围均含上下限。
- 「数据检查」标记主要信息缺失、署名异常、PDF 缺失与疑似重复。题目忽略大小写、空白和标点，另按 DOI 或 PubMed 编号匹配。重复提示仅供人工核对，不会自动合并或删除。
- 加载时会读取一次数据仓文件清单核对 PDF 路径。清单不完整或请求失败时不判定缺失。仅点击「预览首页」后加载 PDF 阅读组件和文件，优先使用首页 PDF，其次取全文第一页。
- 「统计」默认统计当前仓库的全部论文，包含尚未同步的页面修改。近五年包括本年及前四个自然年。点击有记录的统计数字或条形图可返回对应列表。未填写的影响因子单独统计，不计作 0。
- 本地运行 `npm test` 检查作者定位、模板、筛选、数据检查和字段更新。

## GitHub Pages

- 站点：`https://shalom-lab.github.io/publish-web/`
- Vite `base` 为 `/publish-web/`
- 通过 GitHub Actions（`.github/workflows/deploy-pages.yml`）在 push 到 `main` 时部署
- 仓库：**Settings → Pages → Build and deployment → Source: GitHub Actions**

## BYOK（localStorage）

应用简称：`publish`。两个扁平键，不要合成一个 JSON：

| Key | Value |
| --- | --- |
| `gh-publish-repo` | 一整段 `owner/repo`（数据仓，默认 `shalom-lab/publish`） |
| `gh-publish-token` | GitHub PAT |

**可 Settings 填写，也可事先写入 localStorage；启动会自动读。**

1. 打开页面，在锁定页或「设置」里填写仓库（单个输入框）和 Token
2. 点 **保存**：先测连，通过后才写入 localStorage；失败不写入，并给出中文错误
3. **清除** 会二次确认后删掉这两个键，并清空页面上的论文

清除只删除这两个键，不会动其他应用的 Token。

```js
localStorage.setItem('gh-publish-repo', 'shalom-lab/publish')
localStorage.setItem('gh-publish-token', 'ghp_xxx')
location.reload()
```

### PAT 权限

| Token 类型 | 需要的权限 |
| --- | --- |
| Fine-grained | 选中数据仓，**Contents: Read and write**（只看不改可用 Read-only） |
| Classic | 私有仓勾选 **`repo`** |

全文 / 首页 PDF 也走 Contents API，不放在本站静态文件里。

简介页读取数据仓的 `data/profile.md` 并渲染。代码块正文顶格，字数在右下角，右上角可复制。

## 本地

```bash
npm install
npm run dev
```

开发地址：`http://localhost:5173/publish-web/`

## 不要放进本仓

- `data/publications.json`
- `public/paper/*.pdf`
- PAT、`.env`
