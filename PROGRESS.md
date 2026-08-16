# Autonomo 项目档案（进度 + 上下文 + 继续指引）

> 本文件是项目的"大脑备份"：任何新环境/新会话读此文件即可无缝继续。
> 最后更新：2026-08-16（会话中由 AI 助手维护）

---

## 1. 项目是什么

**Autonomo —— 自主微服务工厂**：一个全自动运营的 AI 数据处理微 SaaS。
流程：发现需求 → 完成需求 → 交付 → 收款，全程自动。
核心保证：**预付点数 + 成本护栏 → 数学上没有任何一单会亏钱**（每单毛利 ≥ 价格×60%）。

- 定位：网页工具站为主（上传→付钱→下载），API/RapidAPI 为辅
- 目标客户：中国财务/文员/运营（发票OCR、流水转Excel、PDF转Excel）
- 语言：Node.js (ESM, 零框架)，数据 JSON 文件持久化

## 2. 关键地址

| 项目 | 地址 |
|---|---|
| GitHub 仓库 | https://github.com/shuaibixx/autonomo |
| 生产站点（Render） | **https://autonomo-0bh8.onrender.com** |
| 健康检查 | https://autonomo-0bh8.onrender.com/health |
| 商店首页 | https://autonomo-0bh8.onrender.com/ |
| API 文档 | https://autonomo-0bh8.onrender.com/openapi.json |
| 站点地图 | https://autonomo-0bh8.onrender.com/sitemap.xml |
| Google 验证文件 | https://autonomo-0bh8.onrender.com/google8869e0efed6377ea.html |
| IndexNow 密钥 | https://autonomo-0bh8.onrender.com/ac87916779772875.txt（Bing等已提交23个URL） |

## 3. 商品（货架 6 项）

| 服务ID | 名称 | 价格 | 类型 |
|---|---|---|---|
| invoice:ocr | 发票/银行流水 OCR 结构化 | $2 | 视觉LLM（图片）或文本LLM（电子发票PDF）→ xlsx |
| pdf:toexcel | PDF 转 Excel | $1 | pdf-parse 提取 + LLM 建表 + exceljs 生成 .xlsx |
| text:translate | 翻译 | $0.25 | LLM |
| text:summarize | 文本摘要 | $0.15 | LLM |
| csv:clean | CSV 清洗去重 | $0.05 | 确定性代码 |
| json:transform | JSON 映射转换 | $0.05 | 确定性代码 |

## 4. 已完成（时间线）

- [x] 项目骨架 + 成本护栏（guard）+ 账本（ledger JSON）+ LLM 适配（deepseek 兼容 OpenAI 协议）
- [x] 服务注册表 + 4 基础服务 + pdf:toexcel + invoice:ocr（含视觉适配 qwen-vl）
- [x] 计费：预付点数 + Stripe（代码待命）+ **支付宝电脑网站支付（代码完成，密钥待填）** + mock 模式
- [x] 交付：API 返回 + SMTP 邮件附件 + webhook 回调
- [x] 网页商店（上传/充值/下单/下载 单页）+ 18 个 SEO 落地页 + sitemap(23 URL) + robots.txt
- [x] 需求雷达 radar（关键词信号打分，每小时自动扫）
- [x] 部署 Render（Docker，已修复 0.0.0.0 绑定 + public/ 进镜像 + PORT 注入）
- [x] 防休眠：UptimeRobot（用户已配，注意其最初误填蓝图ID地址已修正）+ 本机心跳（本机专属，换机后失效）
- [x] Google Search Console：资源已添加、验证文件已部署（HTML 文件方式）、sitemap 提交完成
- [x] Bing/Yandex 等：IndexNow 已推送 23 个 URL
- [x] 营销弹药：marketing/第一周内容弹药.md（知乎×5 + 小红书×5 + 收录清单）
- [x] 决策记录：网页为主+API为辅；收款走**路线A：支付宝/微信（国内）**

## 5. 进行中 / 下一步（按优先级）

1. **用户办纸质手续（无法代劳）**：
   - ① 个体工商户执照（微信"电子营业执照"小程序，免费，1-3天）
   - ② 企业支付宝（支付宝App→商家服务，用执照认证）
   - ③ 开放平台创建应用 + 签约"电脑网站支付"（需已备案域名）
   - ④ 买域名+ICP备案（阿里云/腾讯云，~¥70/年 + 5-10天）
   - 完成后提供 3 个密钥：ALIPAY_APP_ID / ALIPAY_PRIVATE_KEY / ALIPAY_PUBLIC_KEY → 填 Render 环境变量 + ALIPAY_NOTIFY_URL=https://autonomo-0bh8.onrender.com/alipay/notify
2. **DeepSeek API Key**（platform.deepseek.com，注册→API Keys→sk-...）→ Render 环境变量 LLM_API_KEY → 真 AI 上线（现在是 mock）
3. **阿里云百炼（DashScope）Qwen-VL Key** → VISION_API_KEY → 发票OCR 真识别
4. **ADMIN_TOKEN**（管理接口密码）→ Render 环境变量
5. 有流量后：微信支付适配、批量发票OCR、第二周内容弹药

## 6. 技术要点（新电脑/新会话必读）

- 本地运行：`cd autonomo && node src/index.mjs`（默认 8787 端口，mock 模式零配置）
- 结构：src/ 下 config(env) / ledger(账本) / guard(护栏) / llm(文本LLM) / services(货架) / billing(支付) / deliver(交付) / radar(雷达) / seo(SEO页) / openapi / webui(商店) / server(路由+任务队列)
- Dockerfile 注意：必须 COPY public/ 进镜像；监听 0.0.0.0；PORT 用 Render 注入值
- 测试套路：POST /admin/topup 充值（mock）→ POST /jobs 下单 → GET /jobs/:id 轮询 → GET /jobs/:id/file 下载
- 成本护栏：价格×(1-0.6)-0.001 ≥ 最坏token成本×单价，否则拒单退款（见 src/guard.mjs）
- 账本：data/ledger.json（本地文件，**Render 免费盘重新部署会丢**——开始真实收款前需迁 Turso/云 SQLite，工作量约2小时）
- 密钥绝不提交仓库（.env 已 gitignore；真实密钥只进 Render 环境变量）

## 7. 会话决策记录（用户拍板过的）

1. 方向：**网页为主 + API 为辅**（拒绝只做API/只做网页）
2. 获客：**发票OCR细分 + SEO内容工厂**（不做 PDF转Excel 红海主推）
3. 收款：**路线A 国内支付宝/微信**（用户选；Stripe 因中国大陆主体不可注册）
4. 部署：Render 免费版（用户已完成，服务ID srv-da0kr6lg1s2s73bstmv0）
5. 流量：接受"SEO慢热 + 每周30分钟人工发布内容"的组合

## 8. 继续方法（新电脑）

**方式一（推荐，代码侧）**：
```powershell
git clone https://github.com/shuaibixx/autonomo.git
cd autonomo
npm install --registry=https://registry.npmmirror.com
node src/index.mjs   # 本地开发/测试
```
生产站已在 Render 运行，新电脑**无需任何部署**，浏览器直接访问生产 URL。

**方式二（对话侧）**：在 DeepSeek Harness 新会话中粘贴本文件开头并说：
> "继续 Autonomo 项目。先读仓库里的 PROGRESS.md，按'下一步'清单继续推进。当前阻塞在用户办理个体户执照和密钥，先检查这些是否已完成，并继续可自动化的部分（如微信支付适配、批量OCR、内容弹药第二周、Turso 迁移）。"

## 9. 环境事实（当前机器专属，换机后失效）

- 本机后台任务：本地 Autonomo(8787)、cloudflared 隧道（samuel-producing-spec-dreams.trycloudflare.com，临时地址，已不需要——生产在 Render）
- 本机 git 代理：http://127.0.0.1:7890（FlClash），已写入仓库级 config
- npm 使用 npmmirror 镜像（registry.npmmirror.com）
- DSH Harness 本体在 C:\Users\张博为\AppData\Local\hermes（旧，休眠）；当前运行的 DSH 用 npm-cache\_npx\...\@deepseek-ai\dsh（**勿 npm cache clean**）
