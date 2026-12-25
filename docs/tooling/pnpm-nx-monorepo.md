# pnpm + Nx monorepo 笔记

以本仓库为例，记录各个工具负责什么、缓存为什么能生效，以及搭建时踩过的坑。

## 一句话理解

- **pnpm workspace** 管依赖：哪些目录是包，共用一份 `pnpm-lock.yaml`。
- **Nx** 管任务：先跑什么、哪些可以跳过。
- **pnpr** 是可选的服务器，只加速“解析依赖版本”这一步。

三者互相独立。只有 pnpm 也能做 monorepo，包多了、检查变慢了，再加 Nx。

## pnpm：谁是一个包

`pnpm-workspace.yaml` 里写了 `experiments/*/*`，所以这一层里带 `package.json` 的目录会自动成为包，不用逐个登记。只有 README 的实验记录不算包。

`allowBuilds` 控制哪些依赖可以运行安装脚本。安装脚本能在你的电脑上执行任意代码，是供应链攻击的常见入口，所以没有明确需要就不放行。

## Nx：为什么能跳过

Nx 运行任务前，先用输入算出一个哈希。哈希和以前相同，就直接取回上次的结果。`nx.json` 里有三个关键配置：

| 配置 | 作用 | 写错的后果 |
|---|---|---|
| `inputs` | 哪些内容影响结果 | 漏写：该重跑时没重跑，得到假的“通过” |
| `outputs` | 任务生成了哪些文件 | 漏写：命中缓存，但文件没有恢复 |
| `dependsOn` | 必须先完成哪些任务 | 漏写：测试可能跑在旧的构建上 |

本仓库的输入排除了 `.md`，所以只改文档不会重跑测试；加入了 Node 版本，所以换 Node 后会重跑。

`pnpm check` 检查全部包，靠缓存跳过没变的；`pnpm check:affected` 先用 git 与 `main` 比较，只选出受影响的包。直接在 `main` 上提交后，两者没有差异，这时应该用 `pnpm check`。

## 实测

2026-12-25，Windows 11，pnpm 12.30.1，Nx 24.2.1，2 个包共 6 项任务。

| 场景 | 结果 |
|---|---|
| 首次运行 | 6 项全部执行，约 1 分钟 |
| 没有改动 | 6 项全部命中缓存，5～7 秒 |
| 只改 README | 6 项全部命中缓存 |
| 改一个包的代码，运行 `check:affected` | 只执行该包的 3 项 |

## 踩过的坑

### 镜像源缺包，安装却显示成功

- **现象**：Nx 报 `NX workspace root does not exist`，但目录明明存在。
- **原因**：npmmirror 当时没有 `@nx/nx-win32-x64-msvc@24.2.1`。它是可选依赖，pnpm 跳过后没有报错，缺失的结果还写进了 lockfile。Nx 找不到原生模块，退到 WASM 版本后出错。
- **解决**：在仓库的 `.npmrc` 里固定 npm 官方源，删掉 lockfile 重新生成。
- **经验**：带原生模块的工具报错很奇怪时，先查对应平台的包是否真的在 lockfile 里。

### Nx 后台进程让命令一直不退出

- **现象**：`pnpm check 2>&1 | grep ...` 的任务已经跑完，命令却不结束，自动化任务会一直等到超时。
- **原因**：Nx 默认启动 daemon。它继承了输出管道，管道不关闭，`grep` 就一直等。daemon 还会把最新版 Nx 下载到用户目录。
- **解决**：在 `nx.json` 里设置 `"useDaemonProcess": false`。本仓库包很少，实测全部命中缓存时约 5 秒，不比开着 daemon 慢。
- **不适用**：包很多的仓库，daemon 能省下重复分析项目的时间，应先测再决定。

### Nx 缓存默认放在用户目录

- **现象**：仓库在其他盘，任务缓存却写进系统盘用户目录下的 `.nx`。
- **解决**：在 `nx.json` 里设置 `"cacheDirectory": ".nx/cache"`，缓存就留在仓库内，并被 git 忽略。
- **代价**：同一仓库的多个克隆不再共用缓存。

### pnpr 不适合默认启用

- 配置了地址但服务器没开时，需要解析依赖的安装会直接失败，不会退回直连。
- 依赖解析接口要先登录，否则返回 401。
- 代理软件的 fake-ip 模式会把域名解析到 `198.18.0.0/15`，pnpr 默认拒绝连接，需要在 `allowedPrivateNetworks` 里放行。

用法和耗时对比见 [pnpr 说明](../../tools/pnpr/README.md)。

## 来源

- [Nx：加入现有 monorepo](https://nx.dev/docs/guides/adopting-nx/adding-to-monorepo)
- [pnpr：安装加速](https://pnpm.io/pnpr/install-acceleration)
- 本仓库的 [`nx.json`](../../nx.json) 和 [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml)
