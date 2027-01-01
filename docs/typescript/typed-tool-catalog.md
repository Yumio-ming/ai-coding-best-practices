# 让编译器找出漏改的地方

对应的做法见[实践](../../practices/typescript/typed-tool-catalog.md)，代码见[例子](../../experiments/typescript/2027-01-01-typed-tool-catalog/README.md)。

## `as` 和 `default` 关掉了什么

`JSON.parse(text) as Order` 不做任何检查，只是让编译器相信你。数据变了，这一行照样通过，错误会在很远的地方冒出来，比如界面上的 `$NaN`。

`default` 分支也类似。`switch` 里写了 `default: return 'ok'`，以后新增的工具都会悄悄走到这里。对 AI 工具来说这尤其危险：模型会把“ok”当成事实，再转告用户。

所以目标不是“类型写得漂亮”，而是让每次需求变更都留下编译错误，把要改的地方列出来。用 AI 写代码时更有用：AI 改完跑一次类型检查，就知道还漏了哪里。

## 编译器和运行时各管一半

| 问题 | 谁能发现 |
|---|---|
| 加了工具，忘写实现或界面 | 编译器 |
| 字段改名，别处没跟着改 | 编译器 |
| 模型给的输入不合格 | 运行时检查 |
| 数据库里存着旧格式 | 运行时检查 |
| 返回了多余的字段 | 运行时检查 |

最后一条容易忽略。TypeScript 看的是“该有的字段有没有”，多出来的不算错。把数据库整行返回，类型完全正确，内部备注却会发给模型。只有直接写对象字面量时，编译器才会检查多余字段。

## 为什么要把联合类型写成映射

工具名是联合类型时，`handlers[name](input)` 会报错。编译器只知道 `name` 是其中一个、`input` 也是其中一个，不知道两者属于同一个工具。

很多人在这里写 `as any`。更好的办法分两步：

1. 类型都写成“按工具名索引的映射”，例如 `ToolInput[N]`、`Handlers[N]`。
2. 在泛型函数 `<N extends ToolName>` 里使用它们。编译器会把同一个 `N` 代入两边，于是能对上。

例子里的 `specs` 就是为此存在的。它和 `catalog` 是同一个对象，只是换了类型写法，整份推荐代码因此没有一处强行转换数据类型的 `as`。

泛型函数的返回类型要明确写成 `DoneEvent<N>`。不写的话，TypeScript 会把 `name`、`input`、`output` 各自展开成联合类型，三者的对应关系就丢了。

## 同一个 schema 有输入和输出两种形状

`z.int().default(5)` 对模型来说可以不填，对实现来说一定有值。Zod 转换时默认描述输出，所以这个字段会变成必填。给模型看的应该是输入，要写 `io: 'input'`。

输入模式下，`z.object` 不再带 `additionalProperties: false`，而严格模式要求有这一项。所以输入都用 `z.strictObject`。

## 踩过的坑

- **`z.int()` 自带范围。** 它会生成 `minimum: -9007199254740991` 和对应的 `maximum`，哪怕你没写范围。官方文档说，严格模式遇到数值范围会返回 400。SDK 1.25.0 的 `betaZodTool` 不会替你删掉它们，已在测试里确认。400 本身没有用真实 API 验证。
- **`z.unknown()` 的字段不能缺。** 失败的记录没有 `input` 和 `output`，我最初用 `z.unknown()` 声明，结果失败记录全被当成无法识别。要写成 `z.unknown().optional()`。这是测试发现的。
- **不要用 `name in catalog` 判断工具名。** `'constructor' in catalog` 是 `true`。名字来自外部时用 `Object.hasOwn`。
- **SDK 会先检查输入再调用 `run`。** 检查失败时 `run` 不执行，界面也就收不到任何记录。例子让 SDK 的 `parse` 原样放行，把检查放进 `run`，失败才能显示出来。
- **编译器没跑起来，也像是“发现了问题”。** 只看退出码不是 0，路径写错也会让测试通过。所以测试检查的是哪些文件报了错，并加了一个不改代码的对照。

## 还没验证

- 真实模型在严格模式下的表现，以及删掉范围后它会不会更常给出超范围的数字。
- 工具很多时的编译速度。例子里只有两个。

来源：[Zod JSON Schema](https://zod.dev/json-schema)、[Claude schema 限制](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules)、[TypeScript 4.6 发布说明](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-6.html)，查阅于 2027-01-01。
