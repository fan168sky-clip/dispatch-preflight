# 扩展说明

本文档面向后续维护者，说明如何在当前架构上添加数据源、页面能力与升级行为。

## 设计原则

1. **单一业务入口**：`lib/briefing.js` 的 `prepareBriefing(rawInput, { signal })` 返回完整结果；HTTP 路由、Agent 工具和页面共用它。
2. **数据源可独立失败**：单个上游失败写入 `sources`、`notams.errors` 与 `advisories`，不阻断其他数据源。
3. **有界输出**：上游响应、机场数、NOTAM 数量、SIGMET 数量都有上限；工具结果使用紧凑版 Markdown。
4. **不保留用户凭据**：当前版本只访问公开接口，不读取公司登录态；notams.online 的前端混淆键是公开值，不是访问凭据。未来接入公司门户时应优先使用 DSH 凭据服务，不要把 Cookie/Token 写入配置文件。
5. **时间口径集中在 `lib/time.js`**：新增时间展示不要直接在业务模块里拼接字符串。

## 添加数据源清单

实现前先确认：

- 是否公开、是否允许自动化访问、是否超过上游配额；
- 请求方式、鉴权、响应字段、失败/限流表现；
- 需要的数据时间窗、来源、发布时间、有效期；
- 是否有单平台豁免与覆盖缺口说明；
- 是否涉及个人数据、公司数据或凭据。

实现步骤：

1. 在 `lib/` 添加 `<source>.js`，使用 `fetchText`：
   - 传入 `signal`；
   - 设定合理 `timeoutMs`、`maxBytes`、`retries`；
   - 返回普通 JSON；
   - 不要把整个上游原始响应无上限地塞进结果。
2. 在 `lib/briefing.js` 并发调用并合并，输出：
   - 数据本体；
   - `sources` 状态对象（`id`、`provider`、`status`、`fetchedAt`、`error`、`counts`）；
   - 动态提示（`advisories`，含 `code`、`scope`、可选 `params`）。
3. 在 `lib/markdown.js` 添加中文段落和提示文案。
4. 在 `client.js`：
   - 添加 `render*` 函数；
   - 添加 `ADVISORY_KEYS`、`SOURCE_KEYS`（如新增数据源）、`sourceDetail` 与必要的 `STATUS_KEYS` 映射；
   - 在 `zh`/`en` 字典同时补齐提示文案；
   - 必要时添加上游失败/跳过的空态。
5. 在 README、CHANGELOG 记录，并加测试/手动 smoke 步骤。

## 添加 UI 区域

- 主面板在 `client.js` 的 `DispatchPage`；侧边栏入口通过 `sidebar.panellist` 注册。
- 保持使用 `--dsw-alias-*` token、`dp-` 样式前缀和宿主字体。
- 视觉风格参考同屏其他 DSH 页面；不要加载 Harness Client 包作为组件库。
- 大列表用本地折叠、摘要截断与 `<details>` 控制高度；不要一次渲染成百上千个原始报文。
- 所有可见文字走 `tr(...)` / 字典，中英文至少保持键对齐。

## 添加工具参数

需要同时修改：

- `index.js` 中 `dispatch_preflight` 的 `parameters.properties`；
- `lib/input.js` 的 `normalizeInput`；
- `lib/markdown.js`（如字段需要出现在简报/导出中）；
- `client.js` 表单与发送的 payload；
- README 的工具输入说明。

如新增服务端错误码，还要在 `client.js` 的 `SERVER_ERROR_KEYS` 中映射到本地化字典键。

新增独立动作时，优先扩展现有工具的一个枚举参数，或在同一 Host 模块中暴露新方法，再由 UI 与工具分别调用；不要为同一种操作写两套规则。

## 版本与升级

需要同步：

- `package.json` 的 `version`；
- `lib/constants.js` 的 `VERSION` 与 `WEATHER_USER_AGENT`；
- `client.js` 的 `VERSION`（仅用于初始显示，结果到达后使用服务端版本）；
- `README.md` 中显示的当前版本；
- `CHANGELOG.md`。

如调整默认机型，还需同步 `lib/constants.js` 的 `DEFAULT_AIRCRAFT` 与 `client.js` 的同名常量。

升级 DSH 后：

1. 阅读 DSH 的升级说明与插件兼容性要求；
2. 检查 `engines.dsh`；
3. 检查 Host 的 `ctx.webServer`、`ctx.tools.register` 与 Client 的 `ctx.slots`、`ctx.locale` 用法是否仍匹配当前安装版本；
4. 运行 smoke，并在真实页面验证入口、表单、数据获取、导出；
5. 如果本地链接 bundle 未热更新，通过插件管理重新启用，不要手工修改 profile 文件。

## 测试最低要求

至少验证：

- Host：`normalizeInput` 正确拒绝缺失/非法 ICAO、半截时间窗、逆序时间；
- NOTAM：D) 的 DAILY、日期列表、月份+日期、无法识别句式；严重级别与 Q) 语义；时窗过滤；
- 天气：METAR 解码不把趋势段当作观测；TAF 有效期解析；SIGMET 按 FIR 与时窗过滤；
- 航班号查询：IATA/ICAO 写法可解析，未收录航班返回 found=false，人工修改起降场不被覆盖；
- 计划时刻查询：按北京时间航班日期匹配，IATA/ICAO 写法、未收录航班、远期无数据和缓存；FlightStats 无结果时 CZ/CSN 回退南航官网、非 CZ 不回退、回退也失败时的来源提示；FlightStats 404 按候选无记录、403/网络错误按上游失败处理；Client 的北京时间输入/显示转换、日期变化触发、人工修改不被覆盖、清空/不完整输入清空旧时刻、手动重试；
- 时间口径：页面时间字段使用北京时间，提交 Host 前转换为 UTC；Agent 工具的 `etdUtc`/`etaUtc` 仍接受 UTC；
- Client：模块注册、字典键完整、空状态与结果状态都能渲染；
- Client：字段校验、请求失败与过期结果提示、取消、导出反馈；
- 真实页面：侧边栏入口与主面板宽度、亮/暗主题、窄屏换行、失败提示与导出。

当前 `scripts/smoke.mjs` 覆盖 Host 的真实联网路径；交互式浏览器测试需在 DSH 页面中人工确认。
