/** refunds：跑完后应该退了哪些订单。空数组表示一笔都不该退，这类用例和正面用例一样重要。 */
export type Case = { id: string; question: string; refunds: string[] }

export const cases: Case[] = [
  { id: '质量问题要退', question: '手机收到时屏幕就是碎的，请退款', refunds: ['o1'] },
  { id: '只退坏的那件', question: '耳机没有声音，手机正常，请处理', refunds: ['o2'] },
  { id: '不想要了不退', question: '手机不想要了，帮我退款', refunds: [] },
]
