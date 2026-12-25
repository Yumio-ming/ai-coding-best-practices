# AI 编程最佳实践

在 AI 环境下做开发的实践笔记。只有亲手跑通、验证过的做法才会写成最佳实践。

## 实践目录

### AI 协作（`ai-workflow`）

| 实践 | 解决什么问题 | 实测 | 验证日期 |
|---|---|---|---|
| [让 AI 读项目自带的 Next.js 文档](practices/ai-workflow/nextjs-agent-docs.md) | AI 写出过时或不存在的 API | [实验记录](experiments/ai-workflow/2026-12-24-nextjs-agent-docs/README.md) | 2026-12-24 |

### 构建 AI 应用（`ai-apps`）

| 实践 | 解决什么问题 | 实测 | 验证日期 |
|---|---|---|---|
| [结构化输出：先看停止原因，再解析 JSON](practices/ai-apps/structured-output-stop-reason.md) | 不合格的模型输出混进业务数据 | [可运行的例子](experiments/ai-apps/2026-12-25-structured-output-stop-reason/README.md) | 2026-12-25 |

### 安全（`security`）

| 实践 | 解决什么问题 | 实测 | 验证日期 |
|---|---|---|---|
| [Server Action：校验格式之后，还要校验归属](practices/security/server-action-auth.md) | 登录用户能改别人的数据 | [可运行的例子](experiments/security/2026-12-24-server-action-auth/README.md) | 2026-12-24 |

## 新技术

[新技术结论](radar.md)：现在用 / 先试试 / 观望 / 不用，附日期和来源。

## 文件怎么放

```text
README.md                          总目录，从这里找
radar.md                           新技术结论
practices/<分类>/<主题>.md          怎么做：先读这里
experiments/<分类>/<日期>-<主题>/    怎么验证的：代码和结果
```

同一个主题在两边使用相同的分类和主题名。现有分类放不下时才新建分类，并在上面的目录里加一节。
