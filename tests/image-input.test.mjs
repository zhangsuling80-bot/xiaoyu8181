import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProduct, validateImage } from '../server/domain/product.mjs';

const base = { name: '轻行帆布袋', audience: '通勤人群', sellingPoints: '纯色帆布设计；内置小口袋方便收纳。', platform: '京东', tone: '专业可信' };
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ==';

test('无图片时受众与卖点仍为必填', () => {
  assert.match(String(validateProduct({ ...base, audience: '' })), /audience/);
  assert.match(String(validateProduct({ ...base, sellingPoints: '' })), /sellingPoints/);
});

test('有图片时受众与卖点可以留空', () => {
  assert.equal(validateProduct({ ...base, audience: '', sellingPoints: '' }, { hasImage: true }), null);
});

test('有图片时商品名称仍是必填', () => {
  assert.match(String(validateProduct({ ...base, name: '' }, { hasImage: true })), /name/);
});

test('不接受未知字段（图片需在路由层先剔除）', () => {
  assert.match(String(validateProduct({ ...base, image: jpeg }, { hasImage: true })), /不支持的字段/);
});

test('图片只接受 JPEG/PNG/WebP 的 data URL', () => {
  assert.equal(validateImage(jpeg), null);
  assert.equal(validateImage('data:image/png;base64,iVBORw0KGgo='), null);
  assert.equal(validateImage('data:image/webp;base64,UklGRg=='), null);
  assert.match(String(validateImage('https://example.com/a.jpg')), /只支持/);
  assert.match(String(validateImage('data:image/gif;base64,R0lGOD')), /只支持/);
  assert.match(String(validateImage('')), /格式不正确/);
  assert.match(String(validateImage(null)), /格式不正确/);
});

test('超过体积上限的图片被拒绝', () => {
  const huge = `data:image/jpeg;base64,${'A'.repeat(2_300_000)}`;
  assert.match(String(validateImage(huge)), /太大/);
});
