# VitalPath — 健康测评与订阅权限核心后端架构

> **【睿迄科技】全栈开发 2 天挑战** 完整工程交付
>
> **技术栈**：NestJS 11 + TypeScript（独立分层后端）｜Next.js 15 App Router + Tailwind CSS + Recharts（前端漏斗与付费墙）｜Prisma + PostgreSQL（数据建模与迁移）｜Vitest + Supertest + PGlite（单元与真实 PostgreSQL 集成测试）｜GitHub Actions CI

---

## 一、线上演示与快速验证入口

- **公网完整漏斗演示（Netlify + Supabase PostgreSQL）**：https://vitalpath-platform-web.netlify.app
- **后端 API 基础地址（NestJS Serverless 同源挂载）**：https://vitalpath-platform-web.netlify.app
- **交互式 OpenAPI / Swagger 文档**：https://vitalpath-platform-web.netlify.app/api/docs
- **服务与 Supabase 数据库探活**：https://vitalpath-platform-web.netlify.app/api/v1/health
- **GitHub Actions CI 状态**：[![VitalPath CI](https://github.com/zhuyilang/vitalpath-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/zhuyilang/vitalpath-platform/actions/workflows/ci.yml)

### 预置对比测试 Session（已自动写入线上 Supabase PostgreSQL）

| 状态 | `sessionId` | 说明 | 线上直达链接 |
| :--- | :--- | :--- | :--- |
| **已支付会员（ACTIVE）** | `demo-paid-session-001` | 返回完整预测曲线 `forecastCurve`、精确 `targetDate`、BMR/TDEE、宏量营养与周计划 | https://vitalpath-platform-web.netlify.app/result/demo-paid-session-001 |
| **未支付用户（FREE）** | `demo-free-session-001` | 仅返回脱敏 BMI 与近似热量区间，严格剔除受保护字段，返回 `paywall` 提示；可在页面或用 cURL 触发 `/pay` 实时解锁 | https://vitalpath-platform-web.netlify.app/result/demo-free-session-001 |

---

## 二、BetterMe Quiz Funnel 竞品观察与架构决策

实机完整走完 BetterMe Pilates Quiz Funnel（`flow=2117`，从首屏年龄卡片到 `/onboarding`、`/email`、`/progress-graph/default` 及 `/checkout/reason-to-believe` 付费墙）后，我们提炼出该类产品核心数据流与后端设计的 4 个关键判断：

1. **低摩擦匿名会话 + 刷新即恢复**：BetterMe 点击首张卡片即签发 `order=<uuid>` 并贯穿整个漏斗，中途刷新页面会基于该 ID 向服务端拉取已填进度。因此我们在后端设计了 `anonymousToken` + `sessionId` 双重恢复机制，每完成一步即增量写入 PostgreSQL，支持刷新/关页后无缝续填。
2. **核心体征强类型列 + 拓展字段 JSONB 混合建模**：BetterMe 采集了体征核心项（年龄、身高 `cm/ft`、当前体重 `kg/lbs`、目标体重、目标、运动频率）以及大量生活方式与实验字段（睡眠、饮水、饮食偏好、活动动机、`flow=2117`）。我们将算法必需字段建为 PostgreSQL 强类型列与枚举，将营销/实验/生活方式扩展属性存入 `extra_metadata` JSONB，兼顾数据严谨性与业务快速迭代。
3. **付费前价值钩子 vs 服务端强制脱敏**：BetterMe 付费前通过 BMI 刻度条与定性画像建立信任，再在三档订阅付费墙（按日单价折算 + 中档 `MOST POPULAR` 推荐）后解锁完整计划。在我们的后端架构中进一步收紧权限边界：**严禁在非会员接口中下发完整预测曲线并依赖前端模糊遮罩**，所有受保护字段必须在服务端序列化层（Allow-list DTO）彻底剔除。
4. **支付回调必须原子化且幂等**：支付网关回调可能发生网络重试，`/pay` 接口必须具备 `idempotencyKey` 唯一约束，在同一数据库事务内写入交易流水、更新订阅表并同步用户状态。

---

## 三、系统架构与目录结构

```text
.
├── apps/
│   ├── api/                           # NestJS 独立后端
│   │   ├── prisma/
│   │   │   ├── schema.prisma          # PostgreSQL 数据模型（6 张核心表 + 7 个枚举）
│   │   │   ├── migrations/            # 生产级 PostgreSQL SQL 迁移脚本
│   │   │   └── seed.ts                # 幂等预置 demo-paid-session-001 / demo-free-session-001
│   │   ├── src/
│   │   │   ├── common/                # 全局异常过滤器 & 统一响应信封拦截器
│   │   │   ├── prisma/                # PrismaService（支持真实 PG 与测试 Adapter 注入）
│   │   │   ├── health/                # GET /api/v1/health（含 DB 探活）
│   │   │   ├── assessment/            # 测评会话、分步保存、算法引擎、权限脱敏视图
│   │   │   ├── subscription/          # 订阅状态实时过期校验与 SubscriptionContextGuard
│   │   │   └── payment/               # 模拟支付回调 POST /api/v1/pay（及 /pay 别名）
│   │   ├── test/
│   │   │   ├── helpers/test-db.ts     # CI 跑真实 PG16 容器，本地无 Docker 自动起 PGlite 真实 PG 引擎
│   │   │   ├── unit/                  # 算法边界单元测试 + 脱敏零泄露单元测试
│   │   │   └── integration/           # 分步/恢复/并发、订阅与支付闭环、输入注入与越界集成测试
│   │   └── Dockerfile                 # 生产多阶段镜像
│   └── web/                           # Next.js 15 App Router 前端
│       └── src/
│           ├── app/                   # 落地页、/quiz 分步漏斗、/result/[sessionId] 结果与付费墙
│           ├── components/            # QuizFunnel, BodyMetricsStep, BmiGauge, ForecastChart, PaywallCard
│           └── lib/                   # 强类型 API 客户端与响应契约
├── docs/
│   ├── postman_collection.json        # 可直接导入 Postman 的全流程集合
│   ├── schema-erd.md                  # 独立数据库 ERD 文档
│   └── ARCHITECTURE_AND_STUDY_GUIDE.md
├── .github/workflows/ci.yml           # GitHub Actions（PostgreSQL 16 + 迁移 + 种子 + 测试 + 双端构建）
├── docker-compose.yml                 # 本地一键启动 PostgreSQL 16
└── render.yaml                        # Render 一键部署蓝图
```

---

## 四、数据库 Schema 设计（ERD）

```mermaid
erDiagram
    USERS ||--o{ ASSESSMENT_SESSIONS : "starts"
    USERS ||--o{ ASSESSMENT_RESULTS : "owns"
    USERS ||--o| SUBSCRIPTIONS : "has_current"
    USERS ||--o{ PAYMENT_TRANSACTIONS : "makes"
    ASSESSMENT_SESSIONS ||--o{ ASSESSMENT_STEP_ANSWERS : "records_steps"
    ASSESSMENT_SESSIONS ||--o| ASSESSMENT_RESULTS : "produces"
    ASSESSMENT_SESSIONS ||--o{ PAYMENT_TRANSACTIONS : "attributed_to"

    USERS {
        string id PK
        string anonymous_token UK
        string email UK
        SubscriptionStatus subscription_status
        datetime created_at
        datetime updated_at
    }

    ASSESSMENT_SESSIONS {
        string id PK
        string user_id FK
        AssessmentStatus status
        string current_step
        string[] completed_steps
        Gender gender
        FitnessGoal goal
        int age
        float height_cm
        float weight_kg
        float target_weight_kg
        ExerciseFrequency exercise_frequency
        jsonb extra_metadata
        int version
        datetime started_at
        datetime completed_at
        datetime updated_at
    }

    ASSESSMENT_STEP_ANSWERS {
        string id PK
        string session_id FK
        string step_key
        jsonb payload
        int revision
        datetime answered_at
        datetime updated_at
    }

    ASSESSMENT_RESULTS {
        string id PK
        string session_id FK,UK
        string user_id FK
        string algorithm_version
        float bmi
        BmiCategory bmi_category
        int bmr_kcal
        int tdee_kcal
        int recommended_calories
        int daily_calorie_delta
        float weekly_weight_change_kg
        int estimated_weeks
        datetime target_date
        jsonb forecast_curve
        jsonb macro_plan
        jsonb action_plan
        string[] warnings
        datetime calculated_at
    }

    SUBSCRIPTIONS {
        string id PK
        string user_id FK,UK
        SubscriptionStatus status
        string plan_code
        datetime started_at
        datetime expires_at
    }

    PAYMENT_TRANSACTIONS {
        string id PK
        string user_id FK
        string session_id FK
        string idempotency_key UK
        int amount_cents
        string currency
        string plan_code
        string provider
        PaymentStatus status
        datetime paid_at
    }
```

完整表设计与索引说明见 [docs/schema-erd.md](./docs/schema-erd.md)。

---

## 五、API 接口文档与可重放 cURL

后端默认运行在 `http://localhost:4000`，Swagger 交互文档位于 `/api/docs`。所有接口返回统一信封：
- 成功：`{ "success": true, "data": ..., "meta": { "timestamp": "..." } }`
- 失败：`{ "success": false, "error": { "code": "...", "message": "...", "details": ..., "timestamp": "...", "path": "..." } }`

| Method | Endpoint | 功能说明 |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | 服务存活与 PostgreSQL `SELECT 1` 探活 |
| `POST` | `/api/v1/assessments/sessions` | 创建会话（传 `anonymousToken` + `resumeLatest: true` 自动恢复未完成会话） |
| `GET` | `/api/v1/assessments/sessions/:sessionId` | **进度恢复**：返回已填答案、已完成步骤、进度百分比、`version` 与订阅状态 |
| `PATCH` | `/api/v1/assessments/sessions/:sessionId/steps/:stepKey` | **分步保存**：严格字段白名单与数值边界校验，支持乱序/重复提交与 `expectedVersion` 乐观锁 |
| `POST` | `/api/v1/assessments/sessions/:sessionId/calculate` | 校验必填步骤完整度 -> 执行健康评估算法 -> 持久化结果 -> 按订阅状态裁剪返回 |
| `GET` | `/api/v1/assessments/sessions/:sessionId/result` | **鉴权差异化结果**：经 `SubscriptionContextGuard` 查库核验实时订阅状态（含过期判定），FREE 返回脱敏视图，ACTIVE 返回完整视图 |
| `POST` | `/api/v1/pay`（兼容别名 `POST /pay`） | **模拟支付回调**：幂等落库支付流水并原子升级用户订阅状态为 `ACTIVE` |
| `GET` | `/api/v1/subscriptions/:sessionId` | 查询当前订阅详情与历史支付流水 |

### 可重放 cURL 端到端示例（含 `/pay` 回调与付费前后对比）

Postman 集合文件位于：[docs/postman_collection.json](./docs/postman_collection.json)。

```bash
# 线上公网地址（本地调试可改为 http://localhost:4000）
BASE_URL="https://vitalpath-platform-web.netlify.app"
ANON_TOKEN="anon_curl_demo_001"
WEBHOOK_SECRET="vitalpath-sandbox-webhook-secret-change-in-prod"

# 1. 创建会话（服务端签发 HttpOnly vp_owner 归属 Cookie，并绑定 x-anonymous-token 防 IDOR）
SESSION_ID=$(curl -s -X POST "$BASE_URL/api/v1/assessments/sessions" \
  -H "Content-Type: application/json" \
  -d "{\"anonymousToken\":\"$ANON_TOKEN\"}" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.sessionId)")

# 2. 分步保存（4 个必填步骤，携带 x-anonymous-token 校验归属权）
curl -s -X PATCH "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/steps/gender" \
  -H "Content-Type: application/json" -H "x-anonymous-token: $ANON_TOKEN" \
  -d '{"payload":{"gender":"FEMALE"}}'

curl -s -X PATCH "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/steps/goal" \
  -H "Content-Type: application/json" -H "x-anonymous-token: $ANON_TOKEN" \
  -d '{"payload":{"goal":"LOSE_WEIGHT"}}'

curl -s -X PATCH "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/steps/body_metrics" \
  -H "Content-Type: application/json" -H "x-anonymous-token: $ANON_TOKEN" \
  -d '{"payload":{"age":28,"heightCm":165,"weightKg":68,"targetWeightKg":58}}'

curl -s -X PATCH "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/steps/exercise_frequency" \
  -H "Content-Type: application/json" -H "x-anonymous-token: $ANON_TOKEN" \
  -d '{"payload":{"exerciseFrequency":"MODERATE"}}'

# 3. 触发服务端算法计算
curl -s -X POST "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/calculate" \
  -H "x-anonymous-token: $ANON_TOKEN"

# 4. 付费前查询结果（isLocked: true，无 forecastCurve / macroPlan / targetDate）
curl -s "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/result" \
  -H "x-anonymous-token: $ANON_TOKEN"

# 5. 触发带 HMAC-SHA256 签名的模拟支付回调 /api/v1/pay（无签名或篡改参数将被 401 拒绝）
TS=$(node -e "console.log(Date.now())")
IDEM="curl_pay_$SESSION_ID"
SIG=$(node -e "const c=require('crypto');console.log(c.createHmac('sha256','$WEBHOOK_SECRET').update('$TS.$SESSION_ID.quarterly_pro..$IDEM').digest('hex'))")
curl -s -X POST "$BASE_URL/api/v1/pay" \
  -H "Content-Type: application/json" \
  -H "X-Payment-Timestamp: $TS" \
  -H "X-Payment-Signature: $SIG" \
  -d "{\"sessionId\":\"$SESSION_ID\",\"planCode\":\"quarterly_pro\",\"idempotencyKey\":\"$IDEM\"}"

# 6. 付费后再次查询结果（isLocked: false，解锁完整 forecastCurve、macroPlan、actionPlan、targetDate）
curl -s "$BASE_URL/api/v1/assessments/sessions/$SESSION_ID/result" \
  -H "x-anonymous-token: $ANON_TOKEN"

# 7. 直接对比预置的已支付 vs 未支付 Session
curl -s "$BASE_URL/api/v1/assessments/sessions/demo-free-session-001/result"
curl -s "$BASE_URL/api/v1/assessments/sessions/demo-paid-session-001/result"
```

---

## 六、本地一键启动与自动化测试

### 一键运行全部测试（零外部依赖）

```bash
pnpm install
pnpm --filter @vitalpath/api db:generate
npm test
```

> **测试架构亮点**：本地未启动 Docker/PostgreSQL 时，`apps/api/test/helpers/test-db.ts` 会自动启动 **PGlite（进程内真实 PostgreSQL 16 WASM 引擎）** 并执行仓库内真实的 SQL Migration，通过 Prisma Driver Adapter 跑完所有集成测试；而在 GitHub Actions CI 或设置了 `USE_EXTERNAL_TEST_DB=true` + `DATABASE_URL` 时，自动切换为外部 PostgreSQL 16 容器，保证“零门槛本地一键跑通 + CI 真实生产同源库验证”双保险。

### 本地启动全栈服务

```bash
# 1. 启动本地 PostgreSQL（或使用 Supabase / Neon 的 DATABASE_URL 写入 apps/api/.env）
docker compose up -d

# 2. 执行数据库迁移与预置测试数据（demo-paid-session-001 / demo-free-session-001）
cp .env.example apps/api/.env
pnpm db:migrate:deploy
pnpm db:seed

# 3. 并行启动后端（:4000）与前端（:3000）
pnpm dev
```

### 自动化测试覆盖矩阵（实测 5 个套件 / 45 条用例全部通过）

实测 V8 代码覆盖率（`pnpm test:coverage`）：**整体 89.18% 行覆盖 / 100% 函数覆盖**（核心算法 `94.97%`、脱敏呈现 `98.68%`、支付服务 `96.24%`、订阅服务 `94.18%`）。

| 测试文件 | 覆盖场景 | 为什么要测这些场景 |
| :--- | :--- | :--- |
| `test/unit/health-calculator.service.spec.ts` (25) | 减脂/增肌/维持正常路径；男女及 Non-Binary Mifflin-St Jeor 公式；安全热量底线钳位（女性 >=1200kcal）；超长周期 104 周封顶；边界极值（14/100 岁、100/250cm、30/300kg）；负数/零/小数年龄/`NaN`/`Infinity`/缺枚举/危险目标 BMI (<16.5)/减脂目标体重大于当前体重 | 证明核心评估算法不仅算得准，还能兜住极端生理数据与不合理目标，不会算出负热量、除以零或误导性危险建议 |
| `test/unit/result-presenter.service.spec.ts` (4) | `FREE` / `EXPIRED` / `CANCELED` 脱敏视图 vs `ACTIVE` 完整视图，断言序列化后的 JSON 文本与对象键名绝对不包含受保护字段 | 防止后端因对象浅拷贝或字段漏删导致付费数据在 Network 面板泄露 |
| `test/integration/assessment-funnel.spec.ts` (5) | 分步持久化与模拟关页恢复（`anonymousToken` + `GET`）；完全乱序提交步骤；重复提交与修改旧答案（`revision` 递增）；并发乐观锁冲突（同 `expectedVersion` 必一成一 `409 VERSION_CONFLICT`）；无版本号多步骤并发写入零丢失；未填完步骤触发计算返回 `422` 并列出缺失步骤 | 验证真实 PostgreSQL 事务、外键、唯一索引与并发控制下的数据一致性 |
| `test/integration/subscription-and-payment.spec.ts` (5) | 完整端到端流程：FREE 态查结果（含伪造 Header/Query 绕过尝试）-> 带 HMAC 签名的 `POST /api/v1/pay` -> 重复回调幂等校验（库内仅 1 条流水）-> ACTIVE 态查结果解锁完整曲线；`POST /pay` 别名验证；订阅过期后自动实时降级为 `EXPIRED` 并重新上锁；无签名 / 伪造签名 / 篡改金额 / 过期时间戳的 `/pay` 调用一律 `401` 拦截；跨用户 IDOR 越权访问他人已支付会话（含伪造 `vp_owner` Cookie）一律 `403` 拦截 | 完整闭环验证权限拦截、防水平越权（IDOR）、支付回调 HMAC 防伪与幂等、过期回收与前后差异化返回 |
| `test/integration/validation-and-security.spec.ts` (6) | SQL 注入字符串、XSS 脚本、数字字符串注入（`"28"`）、负数/越界值、顶层及 step 内部未知字段提权尝试（注入 `subscriptionStatus: "ACTIVE"`）、未知 sessionId / 未计算结果 `404`、健康检查探活 | 证明全局 `ValidationPipe` + 字段白名单 + 参数化 ORM 能挡住常见非法注入与越界输入 |

### 暂未覆盖的场景与原因说明

1. **真实第三方支付商户清结算与异步对账**：本题要求模拟 `/pay` 回调闭环，现已内置生产级的 **HMAC-SHA256 回调签名验签 + ±5 分钟时间戳防重放 + `idempotencyKey` 幂等事务状态机**，后续切换微信支付/支付宝/Stripe 只需替换对应平台的验签公钥即可。
2. **Playwright 浏览器级 UI E2E 自动化与视觉回归**：2 天冲刺优先把时间投入到后端数据一致性、真实 PostgreSQL 集成测试与 API 边界覆盖上（题目核心加权项）；前端已通过严格 TypeScript 类型检查与 Next.js 生产构建验证。
3. **高并发压测（k6 / Artillery）与分布式 Redis 限流**：单实例 PostgreSQL 乐观锁与事务隔离已通过并发集成测试验证，生产大规模流量场景下再补充连接池（PgBouncer）与分布式限流中间件。

---

## 七、AI 使用复盘

### 1. 如何高效与 AI 协作完成 2 天冲刺

- **数据库建模与约束推敲**：先和 AI 对齐竞品 BetterMe 的用户旅程与状态流转，明确划分“核心强类型字段”与“可扩展 JSONB”，再让 AI 生成 Prisma Schema 与 PostgreSQL 迁移 SQL，我重点审查外键级联策略（`Cascade` vs `SetNull`）和复合唯一索引。
- **核心算法与边界枚举**：将临床热量公式（Mifflin-St Jeor）与安全约束（女性 1200 / 男性 1500 kcal 底线、目标 BMI >= 16.5、目标方向一致性）拆成规则表，让 AI 协助实现纯函数 `HealthCalculatorService` 并系统枚举 `NaN` / `Infinity` / 极值 / 冲突目标用例。
- **测试基础设施与 Mock/Seed 数据**：利用 AI 快速编写确定性的 `seed.ts`（同步产出 `demo-paid-session-001` 与 `demo-free-session-001`）以及 PGlite + 外部 PostgreSQL 双模测试 harness，让测试既能本地零配置一键运行，又能在 GitHub Actions 上对接真实 PostgreSQL 16 容器。

### 2. 有没有一次 AI 给的方案或测试我判断不对、否决掉了？为什么？

**有，而且有两个非常典型的工程踩坑被直接否决并重构：**

1. **否决「在单张会话表上直接 read-modify-write 更新 `completedSteps` 数组」**：
   - AI 最初的草稿是在 `saveStep` 中先查出 `session.completedSteps`，在内存里 `[...existing, stepKey]` 去重后再 `update` 回去。
   - **为什么否决**：在多步骤并发请求（例如弱网重发或快速切步导致 `PATCH /steps/gender` 与 `PATCH /steps/goal` 并发到达）时，经典 Read-Modify-Write 竞态会导致后写入的请求覆盖掉先写入的 `completedSteps` 元素，产生**进度丢失（Lost Update）**。
   - **最终方案**：引入规范化的 `assessment_step_answers` 表并建立 `(session_id, step_key)` 唯一约束，每次分步保存都先原子 `upsert` 步骤记录，再在事务内基于全量已落库步骤重建 `completedSteps`，同时在会话表上增加 `version` 字段支持可选乐观锁（`expectedVersion` 冲突返回 `409 VERSION_CONFLICT`），并在 `assessment-funnel.spec.ts` 中专门写了两条并发集成测试证明该缺陷已被彻底根除。

2. **否决「基于黑名单 `delete result.forecastCurve` 做非会员脱敏」**：
   - AI 早期建议在结果接口把 Prisma 查出来的 `AssessmentResult` 对象展开后，对 `FREE` 用户 `delete` 掉 `forecastCurve` 字段即可。
   - **为什么否决**：黑名单删字段模式非常脆弱——一旦后续迭代给 `assessment_results` 新增付费字段（如 `bmrKcal`、`macroPlan`、`actionPlan`、`targetDate`），只要漏删一个字段就会直接把付费数据泄露给免费用户。
   - **最终方案**：在 `ResultPresenterService` 中采用**严格白名单（Allow-list）构造法**，为非会员显式拼装 `RedactedAssessmentResultView`；同时在单测与集成测试中直接对 `JSON.stringify(response.body)` 断言不包含任何受保护键名，并测试伪造 `X-Subscription-Status: ACTIVE` Header 无法绕过服务端 `SubscriptionContextGuard` 的数据库核验。

---

## 八、线上部署架构（已部署上线）

- **数据库**：Supabase PostgreSQL 16（Singapore `ap-southeast-1`，通过 Prisma Migrations 自动维护表结构与外键约束）。
- **应用层**：Netlify 全栈部署（Next.js 15 App Router + NestJS Serverless Function via `netlify.toml`，同源挂载 `/api/*` 与 `/pay`，零 CORS 摩擦、自动 HTTPS）。
- **持续集成**：GitHub Actions（`.github/workflows/ci.yml`）在每次 push 自动拉起 PostgreSQL 16 容器，执行迁移、种子、类型检查、43 条单元与集成测试及前后端生产构建。
- **容器化备选**：仓库同时保留 `apps/api/Dockerfile`、`docker-compose.yml` 与 `render.yaml`，支持任意容器平台独立部署。
