// 判断一个 IP 能不能访问：只放行公网地址。
import { BlockList, isIPv4, isIPv6 } from 'node:net'

// IPv4：公网地址太散，只能列出不许访问的段（来自 IANA 特殊用途地址表，另加组播）。
const blockedV4 = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8], // 本机
  ['10.0.0.0', 8], // 内网
  ['100.64.0.0', 10], // 运营商内网，一些云的元数据服务也在这里
  ['127.0.0.0', 8], // 本机
  ['169.254.0.0', 16], // 链路本地，云的元数据服务 169.254.169.254
  ['172.16.0.0', 12], // 内网
  ['192.0.0.0', 24], // 协议保留
  ['192.0.2.0', 24], // 文档示例
  ['192.88.99.0', 24], // 已废弃的 6to4 中继
  ['192.168.0.0', 16], // 内网
  ['198.18.0.0', 15], // 性能测试
  ['198.51.100.0', 24], // 文档示例
  ['203.0.113.0', 24], // 文档示例
  ['224.0.0.0', 4], // 组播
  ['240.0.0.0', 4], // 保留和广播
] as const) blockedV4.addSubnet(net, prefix, 'ipv4')

// IPv6：公网单播目前都在 2000::/3，先只放行它，再去掉里面的特殊段。
// ::1、fc00::/7、fe80::/10、::ffff:127.0.0.1、64:ff9b::/96 都不在其中，自然被拒绝。
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
const blockedV6 = new BlockList()
for (const [net, prefix] of [
  ['2001::', 23], // 协议保留，含 Teredo
  ['2001:db8::', 32], // 文档示例
  ['2002::', 16], // 6to4，里面可以藏一个 IPv4 地址
  ['3fff::', 20], // 文档示例
] as const) blockedV6.addSubnet(net, prefix, 'ipv6')

export function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) return !blockedV4.check(address, 'ipv4')
  if (isIPv6(address)) return globalV6.check(address, 'ipv6') && !blockedV6.check(address, 'ipv6')
  return false
}
