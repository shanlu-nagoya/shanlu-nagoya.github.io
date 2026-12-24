# shanlu-nagoya.github.io

Personal academic website for Shan Lu, Nagoya University.

---

## 网站样式（`assets/site.css`）

所有页面共用 `assets/site.css`，里面定义颜色、字体、顶栏、按钮和深色模式。

- 主页和 `/phd/` 先加载它，再写自己的样式；项目页和会议页先写旧样式，再加载它，由它覆盖旧的颜色和字体。
- 改颜色只需改 `:root` 里的变量：`--slate` 是链接色，`--accent` 是红色强调，`--hero` 是页面顶部深色带的底色。深色模式的颜色在 `@media (prefers-color-scheme: dark)` 里，跟随访客的系统设置。
- 主页和 `/phd/` 顶部的光迹图是页面里的内嵌 SVG（`class="trails"`）。访客的系统开启"减少动态效果"时，虚线不会流动。

---

## 博士与博士后招聘页、加密的资助信息（`/phd/`）

`phd/index.html` 是公开的招聘页：研究方向、博士生的申请流程、博士后的申请方式。资助信息有两处，都要输入密码才能看到，用的是同一个密码：

- **博士生奖学金**：输入密码后，浏览器下载奖学金 Excel 文件。
- **博士后资助**：输入密码后，页面上显示资助卡片（JSPS 外国人特别研究员、名古屋大学 YLC 特任助教）。

页面有英文、日文、简体中文三种语言（`lang-en`、`lang-ja`、`lang-zh`），改文字时三处都要改。默认显示英文，浏览器语言为中文时自动显示中文；链接加 `?lang=zh`（或 `en`、`ja`）可直接打开指定语言，例如 `https://shanlu-nagoya.github.io/phd/?lang=zh`。

### 文件结构

```
phd/index.html              ← 公开页面（研究方向、申请流程、两个密码框）
phd/funding.enc.json        ← 加密后的博士生奖学金 Excel（可以公开提交）
phd/postdoc.enc.json        ← 加密后的博士后资助卡片（可以公开提交）
tools/funding.mjs           ← 加密/解密脚本（Node 18+，无需安装依赖）
private/Nagoya_University_PhD_Funding_2027.xlsx  ← 奖学金 Excel 原件（已被 .gitignore 排除，绝对不要提交）
private/postdoc-funding.html                     ← 博士后资助卡片原件（同上）
private/PASSWORD.txt                             ← 当前密码（同上）
```

本仓库是公开的，所以**只提交加密文件**。浏览器用密码在本地解密（PBKDF2-SHA256 60 万次迭代 → AES-256-GCM），然后以原文件名下载。没有密码的人即使拿到这两个 `.enc.json` 文件也读不到内容。

### 更新奖学金文件

```bash
# 1. 用 Excel 编辑 private/ 里的原件（文件名可以改，例如换成 2028 年版；格式也可以是 PDF 等）

# 2. 加密（会询问两次密码；沿用旧密码，或者输入新密码即完成换密码）
node tools/funding.mjs encrypt private/Nagoya_University_PhD_Funding_2027.xlsx

# 3. 只提交加密文件
git add phd/funding.enc.json
git commit -m "Update PhD funding file"
git push origin main
```

学生下载到的文件名就是第 2 步里文件的名字。

### 更新博士后资助卡片

```bash
# 1. 编辑 private/postdoc-funding.html（每段文字有 lang-en / lang-ja / lang-zh 三种语言，三处都要改）

# 2. 加密到 phd/postdoc.enc.json（必须用和奖学金文件相同的密码）
node tools/funding.mjs encrypt private/postdoc-funding.html --to phd/postdoc.enc.json

# 3. 只提交加密文件
git add phd/postdoc.enc.json
```

### 从加密文件恢复原件

如果本机没有原件（例如换了电脑），可以从线上的加密文件恢复到 `private/`：

```bash
node tools/funding.mjs decrypt                               # 奖学金 Excel
node tools/funding.mjs decrypt --from phd/postdoc.enc.json   # 博士后资助卡片
```

### 密码与更换密码

当前密码记在 `private/PASSWORD.txt`（同样不会上传）。

两个文件都要用新密码重新加密（两处的第 2 步都执行一次），否则页面上会出现一个能打开、一个打不开的情况；旧密码随即失效。换完后同时更新 `private/PASSWORD.txt`。建议每年更换一次，因为拿到密码的学生可以把它转告别人。

---

## 研究室内部资料（`/lab/`，学生专用）

`https://shanlu-nagoya.github.io/lab/` 是给自己学生看的内部资料：研究室规则、年度计划与目标、研究方法、论文投稿流程、论文写法、文献、代码与交接。页面不出现在主页上，也设置了不让搜索引擎收录。学生输入密码后才能看到内容，语言有日语和英语两种。

密码和 `/phd/` 的**不是同一个**（`/phd/` 的密码是给申请者的）。当前密码记在 `private/LAB_PASSWORD.txt`（不会上传）。

### 文件结构

```
lab/index.html                 ← 公开的外壳页面（只有密码框和阅读界面，没有内容）
lab/content.enc.json           ← 加密后的全部内容（可以公开提交）
tools/lab.mjs                  ← 生成预览、加密、恢复原稿的脚本（Node 18+，无需安装依赖）
private/lab/pages/*.md         ← 原稿，一页一种语言一个文件（已被 .gitignore 排除，绝对不要提交）
private/LAB_PASSWORD.txt       ← 当前密码（同上）
```

原稿文件名的格式是 `编号-页面名.语言.md`，例如 `02-year-plan.ja.md` 和 `02-year-plan.en.md` 是同一页的日语版和英语版；编号决定目录里的顺序。每个文件的第一行 `# 标题` 是页面标题。链接到另一页时写 `[文字](#/页面名)`，例如 `[論文投稿プロセス](#/paper-workflow)`。支持的写法：标题、段落、列表（`- [ ]` 是勾选框）、`>` 提示框、表格、代码块、`**粗体**`、`*斜体*`、`` `代码` ``、`[链接](网址)`。

### 更新内容

```bash
# 1. 编辑 private/lab/pages/ 里的 Markdown（日语版和英语版都要改）

# 2. 生成预览，双击打开 private/lab/preview.html 检查（这一步不加密，也不上传）
node tools/lab.mjs preview

# 3. 加密（会询问两次密码，输入 private/LAB_PASSWORD.txt 里的密码）
node tools/lab.mjs encrypt

# 4. 只提交加密文件
git add lab/content.enc.json
git commit -m "Update lab notes"
git push origin main
```

新增一页：在 `private/lab/pages/` 里加两个文件（例如 `08-new-topic.ja.md` 和 `08-new-topic.en.md`），然后执行第 2–4 步。只写了一种语言时，另一种语言的页面会显示已有的版本，并注明"还没有这个语言的版本"。

### 从加密文件恢复原稿

换了电脑、本机没有原稿时，可以从线上的加密文件恢复 `private/lab/pages/`：

```bash
node tools/lab.mjs restore           # 已有的文件不覆盖
node tools/lab.mjs restore --force   # 覆盖已有的文件
```

### 更换密码

用新密码执行一次 `node tools/lab.mjs encrypt` 并提交，旧密码立即失效；然后更新 `private/LAB_PASSWORD.txt`。学生毕业后，建议每年更换一次。学生在页面上勾选"この端末で記憶する"后，密码会保存在他们自己的浏览器里；换密码后，下次打开时会重新要求输入。

---

## Conference Tracker 更新说明

会议数据保存在 `update_conferences.py` 的 `CONFERENCES` 列表中，依据会议官网和学会公告核对，不使用爬虫自动覆盖数据。

### 文件结构

```
update_conferences.py   ← 编辑这里来添加/修改会议
conferences/
  data.json             ← 由脚本生成，不要手动编辑
  index.html            ← 前端展示页面
```

### 会议分类（现有）

| Category | 包含会议 |
|---|---|
| Communications | ICC, GLOBECOM, WCNC, INFOCOM, ICCC, APCC, VTC |
| Information Theory | ISIT, ITW, ISITA |
| Optical Communications | OECC, ACP |
| ITS | IEEE IV |

### 如何添加一个新会议

在 `update_conferences.py` 的 `CONFERENCES` 列表里，按年份加入一条记录：

```python
{
    "name": "GLOBECOM 2028",                          # 显示名称（用于去重）
    "full_name": "IEEE Global Communications Conference",
    "organizer": "IEEE",                              # 主办方
    "category": "Communications",                    # 分类（见上表）
    "deadline": "2028-05-01",                        # 投稿截止日（YYYY-MM-DD，不知道填 None）
    "notification": None,
    "start": "2028-12-05",                           # 会议开始日
    "end":   "2028-12-09",                           # 会议结束日
    "location": "TBD",
    "url": "https://globecom2028.ieee-globecom.org/",
},
```

- 日期格式必须是 `"YYYY-MM-DD"` 或 `None`
- `deadline` 是常规论文截稿日，单独征稿的 Workshop、Recent Results 等写在同一会议的 `tracks` 中，各自填写 `label`、`deadline`、`notification` 和 `deadline_url`。可用 `deadline_note` 标注延期或时区。
- 网页按访客的本地日历计算倒计时。先列最近截稿的征稿，再列日期待确认和已截稿的会议。会期已结束的记录折叠显示。具体截止时刻与时区以征稿页为准。

### 更新步骤

1. 对照官网和学会公告，在任务分支修改 `CONFERENCES`。无法确认的日期保留 `None`，官网暂时无法访问时保留已有记录。
2. 在仓库根目录运行 `python update_conferences.py`。脚本校验日期与链接格式，只有会议记录变化才更新 `updated`。
3. 检查生成的 JSON、链接和页面，提交脚本和数据的修改并开草稿 PR，附上官方来源。确认后再合并。

每周核对官网时，只在有实质变化时新建或更新草稿 PR。GitHub Actions 在相关 PR、每周定时和手动触发时，只检查数据和脚本是否一致，不抓取官网，也不写回仓库。

### 为什么改为手动维护？（2026-05-14）

原脚本通过爬虫抓取 vtsociety.org、itsoc.org、ieice.org，
但这些网站频繁返回 403 拒绝访问，导致 VTC、ITW、IEICE 会议大量丢失。
改为手动维护后更稳定，每次更新只需 3 步操作。
