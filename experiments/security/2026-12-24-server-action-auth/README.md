# Server Action 越权：复现与修复

环境：Windows 11，Node.js 22.23.1，Next.js 16.5.3，React 19.3.1，2026-12-24。

## 运行

在仓库根目录运行：

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p server-action-auth
```

测试会启动生产构建，像浏览器一样提交表单，但把 `itemId` 改成别人的。

## 结果：5 项全部通过

| 请求 | 推荐写法 | 反例 |
|---|---|---|
| 未登录 | 拒绝 | 未测 |
| 空 id | 拒绝 | 未测 |
| alice 提交 bob 的任务 | 拒绝，数据不变 | **bob 的任务被改掉** |
| alice 提交自己的任务 | 成功 | 未测 |

## 从哪里读起

1. `app/actions.ts`：两种写法的对比，只差更新时的归属条件
2. `lib/db.ts`：归属条件放在哪里
3. `test/attack.test.mjs`：怎样伪造请求

`lib/session.ts` 使用明文 cookie，数据存在内存里，都只为演示，不要用于真实项目。
