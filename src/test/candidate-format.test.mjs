import assert from 'node:assert/strict';import {normalizeCandidates as n} from '../cfdata-scheduler.mjs';
assert.equal(n('173.245.49.197:2083#US 电信优选[176ms]\\\n141.101.122.187:443#US 电信优选[180ms]\\').text,'173.245.49.197 2083\n141.101.122.187 443\n');
assert.equal(n('\uFEFF104.19.176.253:2096#备注\r\n104.19.176.253 2096\r\n192.0.2.1',8443).text,'104.19.176.253 2096\n192.0.2.1 8443\n');
assert.equal(n('IP地址,端口号,网络延迟\n192.0.2.1,2083,20ms').text,'192.0.2.1 2083\n');assert.equal(n('[2001:db8::1]:443#test\n2001:db8::2').count,2);
for(const x of ['173.245.48.0/20','192.0.2.1:65536','bad:443','192.0.2.1:0','#nothing'])assert.throws(()=>n(x));
console.log('PASS annotated colon addresses, backslash, BOM, CRLF, deduplication, fallback, CSV, IPv6, CIDR/bad-port rejection');
