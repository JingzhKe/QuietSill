# QuietSill · 静窗专注工作台

一款 **100% 本地离线、全模块可插拔、支持 AI 60 秒零编译造插件** 的 Electron 桌面沉浸自习室与知识工作台（灵感源自 [DeskSill](https://github.com/mmmmiss/DeskSill)）。

## 核心特性

- **4K 沉浸专注自习室 & 番茄钟**：6 套精绘静谧书房宽屏壁纸（雪山书房、京都樱庭、雨山暖灯、晨雾林屋、晴夏海窗、星夜阁楼）+ 氛围动态微粒 + 支持导入本地视频/图片及扫描 Wallpaper Engine；内置 6 路 Web Audio 原生自然白噪音混音 + 纯音乐台 + 置顶悬浮迷你计时窗 + Windows 进程级勿扰静音。
- **全局闪念胶囊（`Alt+Space`）**：电脑任意界面一键呼出置顶悬浮胶囊，回车秒存闪念或待办，支持首页一键转待办。
- **今日时间块规划（Time Blocking）**：07:00–23:00 可视化时间轴，四象限任务拖拽排程，并与当日实际番茄钟专注记录同屏对照。
- **每日签到 & 一键自动周报复盘**：365 天 GitHub 风格学习热力图、连续签到统计，支持一键汇总近 7/14/30 天专注、签到、待办与笔记生成 Markdown 周报。
- **四象限待办 & 完成度统计**：艾森豪威尔四象限 + 子任务自动算完成百分比 + Recharts 完成率图表。
- **双链知识笔记 & 关系图谱 & 模板库**：标准本地 `.md` 存储、LaTeX 公式、本地图片粘贴、力导向双链关系图谱，内置办公/学术常用模板库且支持 `Ctrl+K` 一键搜索复制。
- **思维导图 & 流程图**：类 XMind 快捷键与 Markdown 一键互转；React Flow + Dagre 自动排版；均支持高清 PNG/SVG 导出。
- **重要节点倒数日**：首页置顶核心里程碑截止日与阶段进度条。
- **AI Agent 零编译插件工坊**：6 大+1 核心模块自由插拔排序；内置 4 款官方插件（**🃏 艾宾浩斯记忆闪卡**、**💧 微习惯与喝水打卡**、**📚 Zotero 本机文献只读检索器**、**✍️ 每日字数与阅读追踪**），一句话生成提示词粘回 JSON 即装即用。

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
