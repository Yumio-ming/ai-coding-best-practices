import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPublicAddress } from '../src/address.ts'

const blocked = [
  '0.0.0.0', '10.1.2.3', '100.100.100.200', '127.0.0.1', '127.8.8.8', '169.254.169.254', '172.16.0.1', '172.31.255.255',
  '192.168.1.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
  '::', '::1', 'fc00::1', 'fd00:ec2::254', 'fe80::1', 'ff02::1', '2001:db8::1',
  '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:8.8.8.8', '64:ff9b::7f00:1', '2002:7f00:1::',
  'localhost', '',
]
const open = ['1.1.1.1', '8.8.8.8', '172.15.255.255', '172.32.0.1', '100.128.0.1', '2606:4700:4700::1111', '2001:4860:4860::8888']

test('内网、本机、云元数据和伪装成 IPv6 的地址都被拒绝', () => {
  for (const address of blocked) assert.equal(isPublicAddress(address), false, address)
})

test('公网地址放行，包括紧挨着内网段的地址', () => {
  for (const address of open) assert.equal(isPublicAddress(address), true, address)
})
