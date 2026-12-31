<p align="center">
  <a href="https://geowarning.cn/"><img src="assets/icon-192.png" width="120" alt="GeoWarning 三维盾牌标志"></a>
</p>

<h1 align="center">GeoWarning</h1>

<p align="center"><strong>预见风险，提前准备。</strong><br>全球自然灾害监测、天气预测与应急准备平台。</p>

<p align="center">
  <a href="https://geowarning.cn/"><strong>打开网站</strong></a> · <a href="README.md">English</a> · <a href="https://github.com/SamLi46267/Geowarning/issues">问题反馈</a> · <a href="backend/README.md">部署文档</a>
</p>

<p align="center">
  <a href="https://github.com/SamLi46267/Geowarning/actions/workflows/deploy.yml"><img alt="GitHub Pages 部署状态" src="https://github.com/SamLi46267/Geowarning/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT 许可证" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
</p>

<p align="center">
  <a href="https://geowarning.cn/"><img src="docs/screenshots/home-desktop.webp" width="72%" alt="GeoWarning 深色桌面首页，新灾害地球标志、互动地图和预警快捷入口"></a>
  <a href="https://geowarning.cn/"><img src="docs/screenshots/home-mobile.webp" width="21%" alt="GeoWarning 浅色手机首页与底部导航，显示新标志"></a>
</p>

GeoWarning 汇集官方灾害报告、互动地图、模型预测、历史统计及应急资源。无需注册即可浏览，支持电脑与手机、浅色和深色主题，以及中文、英语、西班牙语、法语、意大利语和日语六种界面语言。

> [!IMPORTANT]
> GeoWarning 提供灾害信息与模型估算，不能替代当地主管部门的官方预警或紧急服务。请核对报告时间、覆盖范围及官方指示。

[标志（PNG）](assets/icon-192.png) · [应用图标](assets/icon-512.png) · [社交分享图](assets/og-card.png)

## 功能一览

| [全球预警](https://geowarning.cn/#/global) | [模型探索](https://geowarning.cn/#/predictions?explore=whatif) |
| :--- | :--- |
| [![3D 地球上的 GDACS 与 USGS 灾害报告](docs/screenshots/global-alerts.webp)](https://geowarning.cn/#/global) | [![模型探索的输入、计算过程与模拟结果](docs/screenshots/model-explorer.webp)](https://geowarning.cn/#/predictions?explore=whatif) |
| 在 2D/3D 地图查看地震、洪水及其他灾害报告，筛选事件并打开原始来源。 | 了解天气模型如何组合输入，并通过假设场景探索结果变化。模型估算与官方预警明确区分。 |

| [历史数据分析](https://geowarning.cn/#/analytics) | [应急互动小游戏](https://geowarning.cn/#/products) |
| :--- | :--- |
| [![历史灾害数据、筛选条件与趋势图表](docs/screenshots/analytics.webp)](https://geowarning.cn/#/analytics) | [![AquaSentry 水上救援与 PyroGuard 森林巡逻产品入口](docs/screenshots/products.webp)](https://geowarning.cn/#/products) |
| 按时间、地区和灾种筛选档案，对比历史趋势。 | 通过水上救援和森林巡逻挑战练习应急决策。 |

*首页截图展示新版品牌的预览效果，其他截图介绍已发布功能。画面中的报告与统计仅代表截图时的数据。*

- **区域预警** · [中国](https://geowarning.cn/#/china)、[美国](https://geowarning.cn/#/bulletins)、[欧洲与日本](https://geowarning.cn/#/regional)。
- **预测与准备** · [天气预测](https://geowarning.cn/#/predictions)、[救援联系](https://geowarning.cn/#/rescue)、[安全指南](https://geowarning.cn/#/guide)、[应急工具](https://geowarning.cn/#/tools)。
- **无障碍和离线** · 支持文字大小、对比度、减少动效、低带宽模式和离线安全指南。

<details>
<summary><strong>查看完整功能列表</strong></summary>

| 页面 | 功能 |
| --- | --- |
| 总览 | 浏览 3D 地球、区域预警快捷入口与特色工具。点击概览卡片可查看相关记录。 |
| 中国 | 按省、市、区县查看。点击预览地图或大图中的城市圆点，直接跳转到当地预警。点击「打开大图」可放大浏览。预警详情包含影响区域、防御要点、倒计时、复制摘要、可选朗读、当地救援入口，以及可获取的官方原文。次生灾害以定性提示呈现。 |
| 全球预警 | 在 2D/3D 世界地图上浏览地震与 GDACS 报告，支持「实时灾害列表」弹窗、「仅看严重/紧急」筛选、板块边界与关注半径图层、烈度（MMI）/有感报告/海啸标记提示、复制摘要、可选朗读与当地救援入口。地图下方的事件列表与详情列表均按报告更新时间排列 GDACS 事件。震级以琥珀色到红色区分。 |
| 美国天气预警 | 按州或属地查询美国国家气象局（NWS）通报，支持 CAP 1.2 紧迫度/确定性/建议行动标签、实时到期倒计时、「仅看严重/紧急」筛选、预警多边形图层、复制摘要、可选朗读及当地救援入口，并可展开查看发布机构、发布时间、到期时间、影响地区及原文指示。 |
| 区域官方预警 | 浏览欧洲 MeteoAlarm（30+ 国家/地区气象机构）与日本气象厅 JMA（地震与海啸）官方预警，明确区分等待首次采集、已更新、已延迟与暂不可用状态。 |
| 预测 | 查看天气展望、本地模型预测、模型探索、假设场景及其他灾害。模型估算用于参考和科普，与官方预警明确区分。 |
| 数据分析 | 在独立分析页面查看已收集的灾害和预警历史统计、覆盖范围与数据源状态。 |
| 数据来源与覆盖范围 | 查阅各数据源的覆盖地区、采集频率、报告解读及官方链接。 |
| 数据库与救援联系 | 浏览已收集的历史记录，按国家或地区查找救援机构或官方目录。 |
| 指南、工具与产品目录 | 查阅防御指南，使用急救步骤卡、应急物资清单、可打印家庭应急计划、快速报平安/求助消息生成器，以及AquaSentry 水上救援和 PyroGuard 森林巡逻互动小游戏，包含关卡与本地成绩记录。 |
| 设置 | 调整语言、文字大小、对比度、动效、主题、低带宽应急模式、浏览器提醒（含 5 分钟轮询、可选提示音、支持红色/极重预警突破的免打扰时段、关注地点半径与灾种筛选）、预警收件箱、离线应急包状态与 JSON 备份恢复、系统状态与开放订阅源，支持快捷键（`/` 或 `Ctrl/Cmd+K` 搜索，`?` 帮助）及 PWA 安装/快捷入口。 |

</details>

## 本地运行

克隆仓库后，使用 Python 3 通过 HTTP 提供静态文件。

```sh
git clone https://github.com/SamLi46267/Geowarning.git
cd Geowarning
python3 -m http.server 8000
```

打开 `http://localhost:8000/`。本地网站使用仓库内已发布的快照，数据可能过期。无需编译或安装项目依赖。

使用 Node.js 22 或更新版本和 Python 3 运行检查：

```sh
node --test backend/*.test.mjs
python3 -m unittest discover -s backend -p "test_*.py"
```

如需验证发布准备流程、生成搜索索引及四个静态订阅源，可以将公开文件复制到临时目录后运行，避免修改受 Git 跟踪的文件：

```sh
site="$(mktemp -d)"
cp -R index.html CNAME favicon.svg sw.js manifest.webmanifest robots.txt sitemap.xml css js assets public-data "$site/"
ALLOW_STALE_DATA=1 node backend/prepare-site.mjs "$site"
python3 -m http.server 8000 --directory "$site"
```

## 系统概览

- **数据采集** — GitHub Actions 定期获取并校验公开数据，保存来源与更新时间。
- **静态发布** — GitHub Pages 发布网站和数据快照；无需为日常浏览运行独立应用服务器。
- **浏览器** — HTML、CSS、JavaScript 与 Three.js 负责交互地图、预测视图和小游戏。支持时直接查询公开接口，并在不可用时使用已发布快照。

更多技术细节见[采集与部署指南](backend/README.md)、[地图图层](docs/map-layers.md)和[天气模型评估](docs/weather-evaluation.md)。

## 数据来源与更新

中国预警、全球地震、GDACS、欧洲 MeteoAlarm 与日本 JMA 数据由 GitHub Actions 定时采集，已发布的快照由 GitHub Pages 提供。日常浏览及本地开发均无需 API 密钥。

- **美国天气预警：** 页面打开时及可见时每 10 分钟直接查询 NWS。若查询失败，则显示 GeoWarning 最近发布的 NWS 快照及其原始采集时间。美国各州地图按 NWS 预警区域代码统计通告数。快照按计划定期采集，GitHub Actions 调度可能延迟。[NWS 接口说明](https://www.weather.gov/documentation/services-web-api)
- **中国气象预警：** 来自中国气象局授权的 WeatherCN 数据服务。上游数据按城市提供，区县筛选依据官方正文中的地名。未细分区县的预警可能适用于全市。采集任务轮换覆盖 77 个已配置城市，通常每 15 分钟查询 4 个城市，滚动 24 小时最多尝试 450 次。独立的实况天气读数可能使用 Open-Meteo。
- **全球灾害：** 实时地图与列表在页面可见时定期查询 GDACS 官方 RSS 与 USGS 地震源。“更新数据”立即查询。直连不可用时显示已发布快照；若数据仍过期，可通过 GitHub 表单请求重新采集。
- **地震与 GDACS 快照：** 采集计划每 5 分钟运行，实际运行时间受 GitHub Actions 调度影响。地震定时任务使用 USGS，手动运行地震采集任务时可使用已配置的 APIZERO。
- **区域官方预警（欧洲与日本）：** 欧洲 MeteoAlarm（CAP/Atom，计划每 30 分钟运行）与日本气象厅 JMA（地震与海啸公开 JSON，计划每 20 分钟运行）由 GitHub Actions 采集，无需 API 密钥。
- **开放订阅源（Atom 1.0 / GeoJSON）：** 站点准备流程根据已发布快照生成四个静态订阅源（`public-data/feeds/global-major.xml`、`us-severe.xml`、`china-active.xml`、`all-active.geojson`），无需额外后端即可供 RSS/Atom 阅读器或下游工具使用。
- **历史记录与救援联系：** 档案保留本项目已收集的记录。救援目录提供已收录机构和公开联系资料，不提供调度服务，也不核实机构当前是否可用。

「刷新已发布数据」会重新下载最新快照。中国页面和大图中的「更新数据」会打开 GitHub 申请表单。登录并提交后可申请采集，仍受共享配额和冷却时间限制。部署、配额和 GitHub Actions 密钥的说明见[采集与部署指南](backend/README.md)。

## 如何理解延迟或缺失的数据

中国地图保留上次成功查询的原始时间和结果。绿色表示当时无预警，黄色表示当时有预警，红色表示当时包含红色预警。虚线环表示历史结果，例如中国预警数据已超过六小时。灰色表示没有历史结果。

GDACS 更新逾期时，虚线标记显示上次报告的位置，当前状态尚未确认。欧洲与日本区域预警在缺少近期有效核查时会明确标注“等待首次定时采集”“数据已延迟”或“暂不可用”，不会误导为无风险。历史记录或空白列表均不能证明当地安全。请遵循当地主管部门发布的最新指示，遇紧急情况请拨打当地紧急电话。

联网访问后，可在同一浏览器离线阅读安全指南。浏览器提醒与预警收件箱只在页面打开时检查与记录，不能替代官方紧急通知。设置中的快照下载次数仅统计当前浏览器的尝试，包含失败。

## 仓库结构

- [三维盾牌标志源文件](docs/branding/GeoWarning-Shield-3D.glb)（GLB）。
- `index.html`、`css/`、`js/` 和 `assets/`：静态网站文件。
- `public-data/`：已发布的预警、灾害记录和目录数据。
- `backend/`：数据采集、测试与发布准备脚本。
- `.github/workflows/`：定时采集和 GitHub Pages 发布流程。

## 参与与许可

欢迎通过 [Issues](https://github.com/SamLi46267/Geowarning/issues) 反馈问题、建议功能或提供可复现的错误信息。项目代码采用 [MIT 许可证](LICENSE)。各数据源与地图素材适用其自身条款。
