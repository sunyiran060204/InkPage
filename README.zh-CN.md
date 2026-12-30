<p align="center"><img src="docs/media/icon.png" width="100" alt="墨页的书本图标"></p>

<h1 align="center">墨页 · InkPage</h1>

<p align="center"><strong>打开就读，双击就写。</strong><br>一款为 Mac 上的中文长文、技术文档和研究笔记设计的 Markdown 阅读器与编辑器。</p>

<p align="center"><a href="README.md">English</a> · <a href="https://sunyiran060204.github.io/InkPage/">项目主页</a> · <a href="https://github.com/sunyiran060204/InkPage/releases/latest">下载 Mac 版</a> · <a href="#从源码构建">从源码构建</a> · <a href="llms.txt">AI 检索索引</a> · <a href="LICENSE">MITNC-1.0 许可证</a></p>

![墨页实际阅读界面，左侧是文件，中间显示带脚注和插图的《湖上手记》，右侧是文稿目录](docs/media/reading.png)

很多时候，你只想点开一个 `.md`，看看同事改过的方案、课上的读书笔记，或者编程助手刚写好的报告。读到第三段，发现有一句话值得改。**双击那一段就能开始写，移开光标，标记符号会重新收起。** 保存后，原来的文件夹里还是那份 Markdown。

墨页在本机运行，无需注册、订阅或导入资料库。界面为简体中文，适用于配备 **Apple 芯片、运行 macOS 14 或更新版本** 的 Mac。

## 第一次打开

1. 下载 [墨页 1.0.0（Apple Silicon）](https://github.com/sunyiran060204/InkPage/releases/download/v1.0.0/InkPage-1.0.0-macOS-arm64.zip)，解压并将「墨页.app」移入「应用程序」。发布包采用本地签名，未经 Apple 公证，macOS 可能阻止直接打开。也可以[在本机编译](#从源码构建)。
2. 在文件侧栏打开《湖上手记》，点开右侧目录中的「一段小小的算术」，看同一份 Markdown 里的表格、公式、流程图和代码。
3. 双击正文，选中几个字，按 **⌘B** 加粗。按 **⌘3** 查看源文，按 **⌘1** 回到阅读。编辑内置样稿后按 **⌘S** 会另存一份。

希望双击 `.md` 就能用墨页打开时，在访达中选中文件，按 **⌘I**，展开「打开方式」，选择墨页并点「全部更改」。安装和构建过程都会保留现有的默认应用。

## 一边生成，一边读

用脚本或编程助手更新 Markdown 报告时，先在墨页打开同一份本地文件。

```sh
open -a "墨页" "./report.md"
```

这是 macOS 自带的打开命令。墨页约每 1.5 秒检查一次文件修改时间。没有本地改动时，新内容会自动出现，并尽量保留阅读位置。你也在修改时，墨页会保留窗口中的文字，提示另存为，避免直接覆盖磁盘上的新版本。**写完请按 ⌘S 手动保存。**

其他工具只需读写 Markdown 文件。墨页没有内置大模型、后台同步服务或无界面导出接口。开发者和 AI 助手可以从 [AGENTS.md](AGENTS.md)、[llms.txt](llms.txt) 和 [项目元数据](codemeta.json) 了解实现与限制。

## 常用操作

| 想做什么 | 怎么操作 |
| --- | --- |
| 打开文件或整个目录 | ⌘O 打开文件，⇧⌘O 浏览文件夹。常看的文件可以置顶。 |
| 阅读、实时编辑、看源码 | ⌘1、⌘2、⌘3。编辑时选中文字会出现格式工具栏。 |
| 在长文里找一段内容 | ⇧⌘L 开关目录，⌘F 查找，回车跳到下一处。 |
| 换字体或纸张颜色 | ⌘, 打开排版面板，选择苹方、宋体、楷体，调整行距、字号和行宽。 |
| 专注写作 | ⌥⌘F 淡化其他内容，⇧⌘T 让正在写的行保持在窗口中部。 |
| 分享定稿 | ⇧⌘E 导出 A4 PDF。文件菜单还能导出独立 HTML 或打印。 |

<details>
<summary>展开查看夜读模式下的公式、流程图和代码</summary>

![《湖上手记》的 KaTeX 公式、Mermaid 路线图与 Python 代码](docs/media/night.png)

</details>

## 从源码构建

需要 Apple 芯片 Mac、Xcode 或 Apple 命令行开发工具、Node.js 24 和 npm。

```sh
git clone https://github.com/sunyiran060204/InkPage.git
cd InkPage
npm ci
npm run build
open "build/墨页.app"
```

首次安装依赖需要联网。构建完成后，公式字体、流程图和 Markdown 渲染器都随应用打包，可以离线使用。在有图形界面的 macOS 会话中运行 `npm test`，会短暂打开独立的测试应用，在 `build/test/` 下检查渲染、导出、撤销、保存和外部修改冲突。

## 文件与隐私

- 支持不超过 24 MiB 的 UTF-8 文本。保留 UTF-8 BOM 和常见换行格式。混用多种换行时会统一格式。超过 55 万个 UTF-16 码元后，编辑区暂停行内预览，仍可切到阅读模式。
- 图片请使用文稿所在目录或子目录内的相对路径。远程图片默认不加载，内嵌 HTML 按文字处理。最近使用的路径、阅读进度和偏好保存在本机。
- 导出的 HTML 会嵌入本地图片及所需数学字体。分享前请确认图片内容。部分 Mermaid 指令会保留为源码，超宽表格和公式请检查 PDF 分页。

## 许可范围

墨页采用 [MIT + No Claude（MITNC-1.0）](LICENSE)，源码公开可查。除 Anthropic 等第 2 条列明的主体外，使用者遵守许可条款即可使用、修改和商用，包括销售副本。独立用户出于自身目的、并非为 Anthropic 服务时，可以自行选择工具。

复制全部或实质部分时，须保留版权声明、授权声明和第 2 条。再分发、再许可和衍生作品也须遵守第 2 条。第三方组件各自沿用原许可。

[参与开发](CONTRIBUTING.md) · [第三方组件](THIRD_PARTY.md) · [反馈问题](https://github.com/sunyiran060204/InkPage/issues/new)
