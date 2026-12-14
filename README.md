# 场记本 · ChangJiBen

一款为话剧导演和场记设计的 Windows 桌面排练工具。左边读台本，右边摆舞台。点到一句台词，就能查看演员的位置、走位路线和道具归属。

[下载 Windows x64 版](https://github.com/Xhlging/ChangJiBen/releases/latest) · [排练速查](话剧场记资料/使用说明.md)


## 第一次排练

1. 在 Releases 下载 **ChangJiBen-Windows-x64.zip**，解压整个文件夹。保留「场记本.exe」旁的「话剧场记资料」目录。需要 Windows x64 和 Edge WebView2 运行时。
2. 双击 **场记本.exe**，在内置示例《末班车》中找到候车室的「小满，等一下。」按空格回放，按 F 放大舞台。
3. 导入自己的 Word（.docx）或纯文本台本。用「搭景」布置平台、桌椅和台阶，切到「摆位」排好演员。准备阶段只保存预置。
4. 选中台词，切到「记走位」，拖动演员画出路线。展开「本句动作」调整先后或设为并行。按 N 写场记，按 M 标记待复排。

## 排练与交接

- **舞台**　支持米制网格、布景方案、道具库存、演员携带、交接与放下。
- **复排**　支持单句回放、跟词预览、片段循环和整场播放。场检可提示潜在冲突，排练时仍需现场核对。
- **交接**　导出带台词和备注的 PNG 走位图，或用场记 JSON 文件移交完整项目。

项目自动保存在本机。换电脑或重要排练结束后，请另行导出场记备份。核心排练功能可离线使用。可选的 AI 整理需要自行配置接口，发送前请确认台本内容可以交给所选服务。

## 从源码构建

在 Windows 上准备 Node.js 24 和 .NET Framework 4.x 的 C# 编译器。仓库已包含桌面构建脚本使用的运行组件。

```powershell
Set-Location 话剧场记资料/源码
node build.cjs
node build.cjs --check
node tests/core.cjs
node tests/passes.cjs
& ./desktop/build.ps1
```

生成的「场记本.exe」位于仓库根目录。桌面程序嵌入构建生成的 HTML。浏览器单独打开 HTML 时使用独立的本机项目库。

交互测试使用 Playwright 和 Chrome。完整的交互、桌面与历史兼容测试还需要本地的示例台本、场记或旧版页面，未随仓库分发。上面的核心与 AI 离线测试可直接运行。

## 第三方组件

[JSZip 与 Lucide](话剧场记资料/源码/lib/NOTICE.txt) · [WebView2 许可](话剧场记资料/运行组件/LICENSE.txt) · [组件声明](话剧场记资料/运行组件/NOTICE.txt)
