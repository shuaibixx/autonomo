# Autonomo — 自主微服务工厂

全自动"发现需求 → 完成需求 → 交付 → 收款"的微 SaaS 引擎。
核心保证：**预付点数 + 成本护栏 → 数学上没有任何一单会亏钱**。

```
┌─────────────┐   ┌──────────────┐   ┌──────────────┐   ┌─────────────┐
│ radar 雷达  │──▶│ guard 护栏   │──▶│ factory 履约 │──▶│ deliver 交付 │
│ 需求发现/打分│   │ 毛利硬保证   │   │ CSV/JSON/LLM │   │ 邮件/回调/API│
└─────────────┘   └──────────────┘   └──────────────┘   └─────────────┘
                          │ 预付点数 ledger + Stripe 收款                    │
                          └────────────────────────────────────────────────┘
```

## 一分钟跑起来（零账号，mock 模式）

```powershell
cd D:\deepseek_haerness\autonomo
node src/index.mjs
```

另开窗口测试完整流程：

```powershell
# 1. 健康检查
curl.exe http://127.0.0.1:8787/health

# 2. 看货架
curl.exe http://127.0.0.1:8787/services

# 3. 充值 10 点（mock 模式直接到账）
curl.exe -X POST http://127.0.0.1:8787/admin/topup -H "Content-Type: application/json" -d "{\"accountId\":\"demo\",\"credits\":10}"

# 4. 下单：CSV 清洗（真实确定性服务，无需 LLM）
curl.exe -X POST http://127.0.0.1:8787/jobs -H "Content-Type: application/json" -d "{\"accountId\":\"demo\",\"service\":\"csv:clean\",\"payload\":{\"csv\":\"name , age\r\nAlice, 30\r\nAlice ,30\r\nBob,25\r\n\"}}"

# 5. 查结果（把 job_xxx 换成返回的 id）
curl.exe http://127.0.0.1:8787/jobs/job_xxx

# 6. 看盈亏账本
curl.exe http://127.0.0.1:8787/admin/ledger

# 7. 手动触发需求雷达
curl.exe -X POST http://127.0.0.1:8787/radar/run
```

## 内置服务与定价（可改 `src/services.mjs`）

| 服务 | 类型 | 价格 | 单位成本上界(默认定价) | 毛利 |
|---|---|---|---|---|
| csv:clean | 确定性 | $0.05 | $0.001(固定成本) | >98% |
| json:transform | 确定性 | $0.05 | $0.001 | >98% |
| text:summarize | LLM | $0.15 | ~$0.002 | >98% |
| text:translate | LLM | $0.25 | ~$0.01 | >95% |

> Token 成本按环境变量里的单价 × 实际 usage 计量；护栏按**最坏情况**
> （最大 token 上限）预估，实际只会更低。

## 不能亏钱的机制（cost-guard）

下单时按顺序执行，任何一步失败都**全额退还**预付点数：

1. **先收款**：账户点数 ≥ 价格才接受订单（预付费，无账期风险）
2. **护栏预检**：`价格 × (1 − TARGET_MARGIN) − 固定成本 ≥ 最坏情况token成本`，不满足→自动拒单退款
3. **硬上限执行**：LLM 调用带 `max_tokens` 上限，实际成本不可能超过预估
4. **失败退款**：任何异常/拒单 → `ledger.release()` 原路退回，账本留痕

于是：**每完成一单，利润 ≥ 价格 × TARGET_MARGIN（默认 60%）**。

## 上线清单（一次性人工操作，约 30 分钟）

1. `npm install`（需要 Stripe 收款时）
2. 注册 [Stripe](https://stripe.com)（个人主体即可）→ 拿 `STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`，配 webhook 指向 `https://你的域名/webhooks/stripe`，监听 `checkout.session.completed`
3. 注册 [DeepSeek 开放平台](https://platform.deepseek.com) → 拿 API Key（成本最低的可用模型之一），按当前官方价目填 `LLM_PRICE_*`
4. `copy .env.example .env` 填好上面三项 + `ADMIN_TOKEN`
5. 部署到任意 VPS（Railway/Render/国内云），开 8787 端口，套域名+HTTPS（Stripe webhook 要求 HTTPS）
6. 设置 `ADMIN_TOKEN` 保护管理接口
7. 把你需要的新服务写进 `src/services.mjs`（模板已给：确定性 / LLM 两类）

## 需求雷达（radar）

- 内置 8 条种子需求（中英关键词），用免费公开的关键词联想接口实时测信号量并打分
- 每小时自动扫描一次（`RADAR_SCAN_INTERVAL_MIN`），日志输出 Top 机会
- 想更强：接入 SerpAPI / Google Trends / 5118 等付费数据源，替换 `src/radar.mjs` 里的 `scan()`
- **诚实声明**：真实的市场量级数据需要付费 API；免费信号只能做相对排序

## 诚实的边界（必读）

1. **收款环节必须真人开一次户**：支付机构（Stripe/支付宝/微信支付）强制实名+主体认证，这是法律要求，任何"全自动"都绕不开。开户之后，收款→记账→交付全自动。
2. **"不亏钱"保证的是每单毛利为正**（护栏数学保证），不代表"一定有客户"。获客是唯一没有硬保证的环节。
3. 严格遵守目标平台条款：本系统的模式是**自营 SaaS 卖服务**，不是用机器人替你在第三方平台上做外包/刷单——后者会被封号。
4. Token 单价会变，上线后定期核对 `LLM_PRICE_*` 与供应商最新价目。
5. 涉及个人信息/版权/医疗/法律的服务不要上，风险不可控。

## 目录结构

```
autonomo/
├─ package.json         # 仅 stripe 一个运行时依赖（mock 模式可零安装）
├─ .env.example
└─ src/
   ├─ index.mjs         # 入口：起服务 + 雷达定时
   ├─ config.mjs        # 配置（env + 默认值）
   ├─ ledger.mjs        # 账本：点数/订单/盈亏（JSON 持久化）
   ├─ guard.mjs         # 成本护栏：毛利硬保证
   ├─ llm.mjs           # LLM 适配器（OpenAI 兼容 + token 计量 + mock）
   ├─ services.mjs      # 货架：服务注册表 + 处理器
   ├─ radar.mjs         # 需求雷达
   ├─ deliver.mjs       # 交付：SMTP 邮件 / webhook 回调
   ├─ billing.mjs       # 收款：Stripe Checkout / mock 充值
   └─ server.mjs        # HTTP API + 任务队列
```
