# QuietSill · 静窗专注工作台

[![Latest Release](https://img.shields.io/github/v/release/JingzhKe/QuietSill?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=0ea5e9)](https://github.com/JingzhKe/QuietSill/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/JingzhKe/QuietSill/total?label=%E7%B4%AF%E8%AE%A1%E4%B8%8B%E8%BD%BD&color=10b981)](https://github.com/JingzhKe/QuietSill/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-2563eb)](https://github.com/JingzhKe/QuietSill/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-slate)](LICENSE)

一款 **100% 本地离线、全模块可插拔、支持 AI 60 秒零编译造插件** 的 Electron 桌面沉浸自习室与知识工作台。

## 📥 下载安装（Windows）

前往 **[GitHub Releases 最新版页面](https://github.com/JingzhKe/QuietSill/releases/latest)** 获取最新版本，或直接点击下方链接下载 **v1.0.6**：

| 版本形态 | 适用场景 | 直接下载（v1.0.6） |
| :--- | :--- | :--- |
| **绿色免安装便携版**（推荐） | 解压/双击即用，数据默认随程序存放在同目录 `QuietSillData/`，方便 U 盘携带或迁移 | [下载 QuietSill-1.0.6-portable.exe](https://github.com/JingzhKe/QuietSill/releases/download/v1.0.6/QuietSill-1.0.6-portable.exe) |
| **标准安装版（Setup）** | 一键安装并自动创建桌面与开始菜单快捷方式，数据默认存于系统用户目录 | [下载 QuietSill.Setup.1.0.6.exe](https://github.com/JingzhKe/QuietSill/releases/download/v1.0.6/QuietSill.Setup.1.0.6.exe) |
| **历史版本归档** | 查看所有版本的更新日志与校验文件 | [查看全部 Releases](https://github.com/JingzhKe/QuietSill/releases) |

> **运行提示**：
> - 开源个人项目未购买商业代码签名，Windows 首次启动若弹出 **Windows Defender SmartScreen** 提示，点击「**更多信息**」→「**仍要运行**」即可。
> - 后续版本可直接在软件内 **「设置与备份 → 检查 GitHub 新版本」** 查看更新日志并下载；如需多设备同步，可在设置中将数据目录指向本机 OneDrive / 坚果云同步文件夹。

## 核心特性

- **4K 沉浸专注自习室 & 番茄钟**：6 套精绘静谧书房宽屏壁纸（雪山书房、京都樱庭、雨山暖灯、晨雾林屋、晴夏海窗、星夜阁楼）+ 氛围动态微粒 + 支持导入本地视频/图片及扫描 Wallpaper Engine；内置 6 路 Web Audio 原生自然白噪音混音 + 纯音乐台 + 4 款完成提示音色 + Windows 桌面系统通知 + 置顶悬浮迷你计时窗 + Windows 进程级勿扰静音。
- **全局闪念胶囊（支持自定义快捷键，默认 `Alt+Space`）**：电脑任意界面一键呼出置顶悬浮胶囊，回车秒存闪念或待办，支持开机静默自启到托盘。
- **今日时间块规划 & 月/周日程总览**：07:00–23:00 可视化时间轴与实际专注同屏对照；月/周日程总览聚合重要节点倒数日、四象限截止待办与每日专注时长。
- **左右双栏分屏对照模式**：一键开启双栏对照（如双链笔记 + 沉浸自习室 / 思维导图 / Zotero），主侧边栏与次级抽屉自动响应收纳，支持拖拽调比例与一键互换。
- **每日签到、专注时段洞察 & 一键周报复盘**：365 天 GitHub 风格学习热力图、连续签到统计、24 小时高效黄金时段曲线与各科目耗时占比分析，支持一键汇总近 7/14/30 天数据生成 Markdown 周报。
- **四象限待办、循环任务 & 30 天回收站**：艾森豪威尔四象限 + 子任务自动算完成百分比 + 每日/工作日/每周/每月自动续期循环任务 + Recharts 完成率图表 + 笔记/待办 30 天防误删回收站。
- **双链知识笔记、Zotero 直连插引文 & 一键转化**：标准本地 `.md` 存储、文件夹分组与 `#标签` 筛选、输入 `[[` 双链实时联想补全与预览点击跳转、笔记内 `Ctrl+F` 查找替换、字数/阅读时长统计、LaTeX 公式与离线 Mermaid 图表实时渲染、本地图片粘贴、力导向双链关系图谱、外部导入与 `.md/.html/.pdf/.zip` 多格式导出；支持笔记内直接只读检索本机 Zotero 插入 GB/T 7714 / APA 引文，一键将笔记转化为艾宾浩斯闪卡或思维导图。
- **离线 PDF 文献精读器**：纯本地零复制打开论文与教材 PDF 并记住页码书签，一键开启「左 PDF + 右双链笔记」双屏对照，支持将选中段落自动带出处与页码摘录写入笔记。
- **思维导图 & 流程图（Mermaid 双向互转）**：思维导图支持 `.xmind/.md/.mm/.json` 导入导出与 Markdown 互转；流程图支持 React Flow + Dagre 自动排版、Mermaid 语法双向互转及 PNG/SVG/Mermaid/JSON 多格式导出。
- **自定义云盘同步目录、数据安全与在线更新**：支持一键迁移/切换数据目录至 OneDrive、坚果云等本地同步盘实现多设备离线同步；内置整库 `.zip` 导出还原、7 天自动本地快照、全局 `Ctrl+/` 快捷键速查浮层及直连 GitHub Releases 检查更新。
- **AI Agent 零编译插件工坊**：9 大核心模块自由插拔排序；内置 4 款官方插件（**🃏 艾宾浩斯记忆闪卡**、**💧 微习惯与喝水打卡**、**📚 Zotero 本机文献只读检索器**、**✍️ 每日字数与阅读追踪**），一句话生成提示词粘回 JSON 即装即用。

## 本地开发与打包

```powershell
# 安装依赖
npm install

# 开发模式（Vite + Electron）
npm run dev

# 类型检查与单元测试
npm run typecheck
npm test

# 构建生产包
npm run build

# 打包 Windows 便携版 (.exe) 与安装版 (Setup.exe)
npm run dist:portable
npm run dist
```

## 开源协议

基于 [MIT License](LICENSE) 开源。
