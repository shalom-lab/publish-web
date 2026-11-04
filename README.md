# publish-web

发表论文管理的 **GitHub Pages 前端**（公开仓）。页面本身不含论文 JSON，也不含 PDF。

数据在 [`shalom-lab/publish`](https://github.com/shalom-lab/publish)（建议保持私有）：`data/publications.json` 与 `public/paper/`。本站用 **BYOK** 从浏览器直连 GitHub API 读取；未配置则不展示任何论文。

密钥只放在浏览器 `localStorage`，不会写入代码、不会提交。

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

同一 GitHub Pages 域名下，若还留着旧键 `gh-token-publish`，启动时会先用来加载；点保存后写入上面的新键。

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
