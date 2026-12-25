# pnpr：可选的依赖解析加速

[pnpr](https://pnpm.io/pnpr) 是 pnpm 团队做的 npm 注册表服务器，可以代替 pnpm 解析依赖。目前是 alpha 版，所以本仓库默认不启用，不开也能正常安装。

## 使用

```bash
pnpm pnpr add-user <用户名>                      # 首次：创建本地账号
pnpm pnpr                                       # 启动，只监听 127.0.0.1:7677
# 在另一个终端：
pnpm login --registry http://127.0.0.1:7677/    # 首次：登录
pnpm_config_pnpr_server=http://127.0.0.1:7677 pnpm install
```

PowerShell 先运行 `$env:pnpm_config_pnpr_server = 'http://127.0.0.1:7677'`，再运行 `pnpm install`。

账号、密钥和缓存都在被 git 忽略的 `.pnpr/` 里。

## 实测结果

2026-12-25，Windows 11，pnpm 12.30.1，pnpr 0.1.0-alpha.24。用 Next.js、Nx 等 7 个直接依赖，每次清空客户端缓存，只生成 lockfile：

| 方式 | 耗时 |
|---|---|
| 直连 npm | 5.5 / 6.1 / 5.1 秒 |
| pnpr，首次 | 6.8 秒 |
| pnpr，已有缓存 | 3.2 / 2.8 / 2.7 秒 |

两种方式生成的 lockfile 完全相同。

## 限制

- lockfile 已是最新时不需要解析，pnpr 没有收益。
- 设置了地址但服务器没开，解析会直接失败，不会退回直连。
- 默认只允许 npm 官方源，用其他镜像会返回 403。
- 以上登录是用接口验证的，`pnpm login` 的交互过程未验证。
