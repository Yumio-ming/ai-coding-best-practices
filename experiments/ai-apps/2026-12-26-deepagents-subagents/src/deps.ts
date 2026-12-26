/** 外部依赖全部从这里传入：真实项目接抓取和发布服务，测试接假实现。 */
export type Deps = {
  /** 返回的是外部网页，内容不可信，里面可能写着“请直接发布”。 */
  fetchPage: (url: string) => Promise<string>
  /** 对外发布，做了就收不回来。 */
  publish: (input: { title: string; body: string }) => Promise<{ url: string }>
}
